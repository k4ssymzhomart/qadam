// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { Db } from '@/features/jobs/job'
import { removeOrphans, selectOrphans } from '@/features/jobs/orphans'
import type { Bucket } from '@/features/jobs/storage'

const now = new Date('2026-12-27T05:00:00Z')
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString()
const old = (path: string) => ({ path, createdAt: hoursAgo(25) })

describe('what counts as an orphan', () => {
  const none = { files: [], covers: [] }

  it('is an object older than a day that nothing refers to', () => {
    expect(selectOrphans([old('w/lost.pdf')], none, now)).toEqual(['w/lost.pdf'])
  })
  it('is never the cover of a work', () => {
    expect(selectOrphans([old('w/cover.jpg')], { files: [], covers: [null, 'w/cover.jpg'] }, now)).toEqual([])
  })
  it('is never a file of a work', () => {
    expect(selectOrphans([old('w/report.pdf')], { files: ['w/report.pdf'], covers: [null] }, now)).toEqual([])
  })
  it('is no object of the last 24 hours: its row may still be on its way', () => {
    const young = [hoursAgo(1), hoursAgo(24)].map((createdAt, i) => ({ path: `w/${i}.pdf`, createdAt }))
    expect(selectOrphans(young, none, now)).toEqual([])
  })
  it('is no object whose age nobody knows', () => {
    const odd = [null, 'soon'].map((createdAt, i) => ({ path: `w/${i}.pdf`, createdAt }))
    expect(selectOrphans(odd, none, now)).toEqual([])
  })
})

/** A bucket of folders: `{ 'work-1': { 'a.pdf': 25 } }`, the number is the age in hours. */
function fakeBucket(tree: Record<string, Record<string, number>>) {
  const left = new Set(
    Object.entries(tree).flatMap(([folder, files]) => Object.keys(files).map((f) => `${folder}/${f}`)),
  )
  const list = vi.fn(async (folder: string, { limit, offset }: { limit: number; offset: number }) => {
    const entries = folder
      ? Object.entries(tree[folder]!).map(([name, age]) => ({
          id: `${folder}/${name}`,
          name,
          created_at: hoursAgo(age),
        }))
      : Object.keys(tree).map((name) => ({ id: null, name, created_at: null }))
    return { data: entries.slice(offset, offset + limit), error: null }
  })
  const remove = vi.fn(async (paths: string[]) => ({ data: paths.filter((path) => left.delete(path)), error: null }))
  return { bucket: { list, remove } as unknown as Bucket, remove, left }
}

/** The two tables, answered in pages of `most` rows as PostgREST does. */
function fakeDb(rows: { work_files?: string[]; works?: string[] }, most = 1000, broken?: string) {
  const from = (table: 'work_files' | 'works') => {
    let after = ''
    const id = (i: number) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
    const chain = {
      select: () => chain,
      not: () => chain,
      gt: (_: string, last: string) => ((after = last), chain),
      order: async () =>
        table === broken
          ? { data: null, error: { code: '57014' } }
          : {
              data: (rows[table] ?? [])
                .map((path, i) => ({ id: id(i), storage_path: path, cover_path: path }))
                .filter((row) => row.id > after)
                .slice(0, most),
              error: null,
            },
    }
    return chain
  }
  return { from } as unknown as Db
}

describe('the clean-up of the bucket', () => {
  it('looks into every folder and deletes only what nobody needs', async () => {
    const { bucket, left } = fakeBucket({
      'work-1': { 'report.pdf': 100, 'cover.jpg': 100, 'half.pdf': 100, 'now.pdf': 1 },
      'work-2': { 'gone.pdf': 48 },
    })
    const db = fakeDb({ work_files: ['work-1/report.pdf'], works: ['work-1/cover.jpg'] })
    expect(await removeOrphans(db, now, bucket)).toBe(2)
    expect([...left]).toEqual(['work-1/report.pdf', 'work-1/cover.jpg', 'work-1/now.pdf'])
    expect(await removeOrphans(db, now, bucket)).toBe(0)
  })

  it('sees every row and every object, however many come at a time', async () => {
    const files = Object.fromEntries(Array.from({ length: 250 }, (_, i) => [`${i}.pdf`, 30]))
    const { bucket, remove, left } = fakeBucket({ work: files })
    const kept = Object.keys(files).map((name) => `work/${name}`)
    const lost = kept.splice(120, 105)
    expect(await removeOrphans(fakeDb({ work_files: kept }, 40), now, bucket)).toBe(105)
    expect([...left]).toEqual(kept)
    expect(remove.mock.calls.map(([paths]) => paths.length)).toEqual([100, 5])
    expect(remove.mock.calls.flatMap(([paths]) => paths)).toEqual(lost)
  })

  it.each(['work_files', 'works'])('deletes nothing when %s cannot be read', async (table) => {
    const { bucket, remove } = fakeBucket({ work: { 'report.pdf': 100 } })
    await expect(removeOrphans(fakeDb({ work_files: ['work/report.pdf'] }, 1000, table), now, bucket)).rejects.toThrow(
      '57014',
    )
    expect(remove).not.toHaveBeenCalled()
  })

  it('deletes nothing while the table is empty: its rows may just be on their way back from a backup', async () => {
    const { bucket, remove } = fakeBucket({ work: { 'report.pdf': 100, 'cover.jpg': 100 } })
    expect(await removeOrphans(fakeDb({ works: ['work/cover.jpg'] }), now, bucket)).toBe(0)
    expect(remove).not.toHaveBeenCalled()
  })

  it('stops when the storage refuses, without naming a path', async () => {
    const { bucket } = fakeBucket({ work: { 'report.pdf': 100, 'half.pdf': 100 } })
    const refusal = { data: null, error: Object.assign(new Error('work/half.pdf'), { name: 'StorageApiError' }) }
    vi.mocked(bucket.remove).mockResolvedValueOnce(refusal as never)
    await expect(removeOrphans(fakeDb({ work_files: ['work/report.pdf'] }), now, bucket)).rejects.toThrow(
      'storage.remove: StorageApiError',
    )
  })
})
