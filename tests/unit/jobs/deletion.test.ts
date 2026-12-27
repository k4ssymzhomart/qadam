// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteRequestedAccounts } from '@/features/jobs/deletion'
import type { Db } from '@/features/jobs/job'

const now = new Date('2026-12-27T00:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()

type Person = { id: string; asked: string | null; role: string; covers: string[]; prepared?: boolean }
const BUCKETS = ['work-files', 'certificates', 'avatars'] as const

/** The database and its buckets. Every step can be told to fail once, as when the function is cut off in the middle. */
function world(people: Person[]) {
  const files = new Map(
    BUCKETS.map((bucket) => [
      bucket,
      new Set(
        people.flatMap(({ id, covers }) =>
          bucket === 'work-files' ? [`${id}-work/report.pdf`, ...covers] : [`${id}/1.pdf`, `${id}/old/2.pdf`],
        ),
      ),
    ]),
  )
  let failing: string | null = null
  const steps: string[] = []
  const step = (name: string) => {
    steps.push(name)
    if (failing !== name.split(' ')[0]) return false
    failing = null
    return true
  }
  const find = (id: string) => people.find((person) => person.id === id)

  const from = (table: string) => {
    const wanted: Record<string, string> = {}
    const due = () =>
      people
        .filter(
          ({ asked, role }) =>
            asked !== null && asked < wanted.deletion_requested_at! && role !== wanted['profiles.role'],
        )
        .filter(({ id }) => !wanted.user_id || id === wanted.user_id)
        .map(({ id, role }) => ({ user_id: id, profiles: { role } }))
    const chain = {
      select: () => chain,
      lt: (column: string, value: string) => ((wanted[column] = value), chain),
      neq: (column: string, value: string) => ((wanted[column] = value), chain),
      eq: (column: string, value: string) => ((wanted[column] = value), chain),
      order: () => chain,
      range: async () => ({ data: due(), error: null }),
      maybeSingle: async () => ({ data: due()[0] ?? null, error: null }),
      not: async () => ({
        data: find(wanted.author_id!)!.covers.map((cover_path) => ({ id: `${wanted.author_id}-work`, cover_path })),
        error: null,
      }),
    }
    if (table !== 'profile_private' && table !== 'works') throw new Error(table)
    return chain
  }
  const rpc = async (name: string, { p_user_id: id }: { p_user_id: string }) => {
    if (step(`${name} ${id}`)) return { data: null, error: { code: '57014' } }
    const person = find(id)!
    // The second call has no certificates to name any more: the first has scrubbed them.
    const certificates = person.prepared ? [] : [`${id}/1.pdf`]
    person.prepared = true
    return { data: { 'work-files': [`${id}-work/report.pdf`], certificates, avatars: [`${id}/1.pdf`] }, error: null }
  }
  const bucketOf = (bucket: (typeof BUCKETS)[number]) => {
    const stored = files.get(bucket)!
    return {
      list: async (folder: string) => {
        const names = [...stored]
          .filter((path) => path.startsWith(`${folder}/`))
          .map((path) => path.slice(folder.length + 1))
        const entries = [...new Set(names.map((name) => name.split('/')[0]!))]
        return {
          data: entries.map((name) => ({ id: names.includes(name) ? name : null, name, created_at: daysAgo(30) })),
          error: null,
        }
      },
      remove: async (paths: string[]) =>
        step(`remove ${bucket}`)
          ? { data: null, error: { name: 'StorageApiError' } }
          : { data: paths.filter((path) => stored.delete(path)), error: null },
    }
  }
  const deleteUser = async (id: string) => {
    if (step(`deleteUser ${id}`)) return { error: { code: 'unexpected_failure' } }
    people.splice(
      people.findIndex((person) => person.id === id),
      1,
    )
    return { error: null }
  }
  const db = { from, rpc, auth: { admin: { deleteUser } } } as unknown as Db
  return {
    run: () => deleteRequestedAccounts(db, now, bucketOf as never),
    fail: (name: string) => (failing = name),
    left: () => people.map((person) => person.id),
    files: () => [...files.values()].flatMap((stored) => [...stored]),
    steps,
  }
}
const person = (id: string, asked: string | null, more: Partial<Person> = {}): Person => ({
  id,
  asked,
  role: 'student',
  covers: [`${id}-work/cover.jpg`],
  ...more,
})

const log = vi.spyOn(console, 'error').mockImplementation(() => {})
beforeEach(() => log.mockClear())

describe('the deletion of accounts', () => {
  it('takes those who asked more than seven days ago, with every file of theirs, and nobody else', async () => {
    const { run, left, files } = world([
      person('old', daysAgo(7.01)),
      person('young', daysAgo(6.99)),
      person('never', null),
      person('admin', daysAgo(30), { role: 'admin' }),
    ])
    expect(await run()).toBe(1)
    expect(left()).toEqual(['young', 'never', 'admin'])
    expect(files().filter((path) => path.startsWith('old'))).toEqual([])
    expect(files().filter((path) => path.startsWith('young'))).toHaveLength(6)
  })

  it('takes no file of somebody else, whatever a student has named as the cover of a work', async () => {
    const { run, files, left } = world([
      person('thief', daysAgo(8), {
        covers: ['victim-work/report.pdf', 'thief-workshop/plan.pdf', 'thief-work/cover.jpg'],
      }),
      person('victim', null),
    ])
    expect(await run()).toBe(1)
    expect(left()).toEqual(['victim'])
    expect(files()).toContain('victim-work/report.pdf')
    expect(files().filter((path) => path.startsWith('thief'))).toEqual(['thief-workshop/plan.pdf'])
  })

  it('leaves out who has changed their mind while others were deleted', async () => {
    const people = [person('a', daysAgo(8)), person('b', daysAgo(8))]
    const { run, left, steps } = world(people)
    const second = people[1]!
    // «Не удалять» while the first one is being deleted
    const push = steps.push.bind(steps)
    steps.push = (name) => ((second.asked = null), push(name))
    expect(await run()).toBe(1)
    expect(left()).toEqual(['b'])
    expect(steps.filter((name) => name.endsWith(' b'))).toEqual([])
  })

  it.each(['prepare_account_deletion', 'remove', 'deleteUser'])('can be repeated after a stop at %s', async (name) => {
    const { run, fail, left, files } = world([person('a', daysAgo(8)), person('b', daysAgo(8))])
    fail(name)
    await expect(run()).rejects.toThrow('deletion: 1 of 2 left for the next run')
    expect(left()).toEqual(['a']) // the next person was not held up
    expect(await run()).toBe(1)
    expect(left()).toEqual([])
    expect(files()).toEqual([])
  })

  it('deletes the account last, when no file is left', async () => {
    const { run, steps } = world([person('a', daysAgo(8))])
    await run()
    expect(steps).toEqual([
      'prepare_account_deletion a',
      'remove work-files',
      'remove certificates',
      'remove avatars',
      'deleteUser a',
    ])
  })

  it('logs neither ids nor paths', async () => {
    const { run, fail } = world([person('a-very-secret-id', daysAgo(8))])
    fail('remove')
    await expect(run()).rejects.toThrow()
    expect(JSON.stringify(log.mock.calls)).toContain('storage.remove: StorageApiError')
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret')
  })
})
