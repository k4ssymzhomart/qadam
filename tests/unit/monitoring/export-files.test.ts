// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The files in «Скачать мои данные» (P7-S15, US-PRIV-06).
type Reply = { data: { path: string; signedUrl: string | null }[] | null; error: { name: string } | null }
const sign = vi.fn<(paths: string[], seconds: number) => Promise<Reply>>()
const bucket = vi.fn<(name: string) => object>(() => ({ createSignedUrls: sign }))
const rpc = vi.fn()
const track = vi.fn()
const viewer = { id: 'u-1', role: 'student', schoolId: 's-1', grade: 9, locale: 'kk', displayName: 'Аружан' }
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc, storage: { from: bucket } }) }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer, requireUserId: async () => viewer.id }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: () => {} }))
const { exportMyData } = await import('@/features/privacy/actions')

const link = (path: string) => `http://storage.test/sign/${path}?token=t`
const file = (n: number, file_name = `${n}.pdf`) => ({
  id: `f-${n}`,
  work_id: 'w-1',
  uploaded_by: 'u-1',
  storage_path: `w-1/${n}.pdf`,
  file_name,
  size_bytes: 1,
})
const answer = (work_files: object[]) => ({ data: { format: 'qadam-export-v1', work_files }, error: null })
async function exported() {
  const result = await exportMyData()
  if (!result.ok) throw new Error(result.error.key)
  return JSON.parse(result.data.json) as { format: string; work_files: object[]; files_signed: unknown[] }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T12:00:00Z') })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  bucket.mockClear()
  track.mockReset()
  rpc.mockReset().mockResolvedValue(answer([file(1), file(2, 'Отчёт & план #2.pdf')]))
  sign.mockReset().mockImplementation(async (paths) => ({
    data: paths.map((path) => ({ path, signedUrl: link(path) })),
    error: null,
  }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('exportMyData', () => {
  it('adds a link for ten minutes to every file, saved under its own name', async () => {
    const data = await exported()
    expect(data.format).toBe('qadam-export-v1')
    expect(data.work_files).toHaveLength(2)
    expect(data.files_signed).toEqual([
      {
        file_id: 'f-1',
        work_id: 'w-1',
        file_name: '1.pdf',
        url: `${link('w-1/1.pdf')}&download=1.pdf`,
        expires_at: '2026-12-27T12:10:00.000Z',
      },
      {
        file_id: 'f-2',
        work_id: 'w-1',
        file_name: 'Отчёт & план #2.pdf',
        url: `${link('w-1/2.pdf')}&download=${encodeURIComponent('Отчёт & план #2.pdf')}`,
        expires_at: '2026-12-27T12:10:00.000Z',
      },
    ])
    expect(bucket).toHaveBeenCalledWith('work-files')
    expect(sign.mock.calls).toEqual([[['w-1/1.pdf', 'w-1/2.pdf'], 600]])
  })

  it('leaves out a file that is gone or not readable', async () => {
    sign.mockImplementation(async (paths) => ({
      data: paths.map((path, i) => ({ path, signedUrl: i ? link(path) : null })),
      error: null,
    }))
    expect((await exported()).files_signed).toEqual([expect.objectContaining({ file_id: 'f-2' })])
  })

  it('is still worth saving when Storage does not answer: it has used one of the five a day', async () => {
    sign.mockResolvedValue({ data: null, error: { name: 'StorageUnknownError' } })
    const data = await exported()
    expect(data.files_signed).toEqual([])
    expect(data.work_files).toHaveLength(2)
  })

  it('without files asks Storage nothing', async () => {
    rpc.mockResolvedValue(answer([]))
    expect((await exported()).files_signed).toEqual([])
    rpc.mockResolvedValue({ data: { format: 'x' }, error: null })
    expect((await exported()).files_signed).toEqual([])
    expect(sign).not.toHaveBeenCalled()
  })

  it('asks for 1000 at most at once, as many as Storage takes', async () => {
    rpc.mockResolvedValue(answer(Array.from({ length: 1001 }, (_, i) => file(i))))
    expect((await exported()).files_signed).toHaveLength(1001)
    expect(sign.mock.calls.map(([paths]) => paths.length)).toEqual([1000, 1])
  })

  it('counts one export of my data, without a name, a path or a file', async () => {
    await exported()
    expect(track.mock.calls).toEqual([
      [
        'export_created',
        { format: 'json', scope: 'my_data' },
        { userId: 'u-1', role: 'student', schoolId: 's-1', grade: 9, locale: 'kk' },
      ],
    ])
  })

  it('the sixth of the day makes no link and is not counted', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PT429', message: 'rate_limited' } })
    expect(await exportMyData()).toEqual({ ok: false, error: { key: 'errors.rate_limited' } })
    expect(sign).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
  })
})
