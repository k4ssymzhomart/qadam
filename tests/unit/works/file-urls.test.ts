import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockDb, refused } from '../teams/mock-db'

// Signed links to the files of a work (P4 §5.4): who is asked whether this person may read it, under which name a file is
// saved (N5), and that «not there» and «not for you» are one answer.
const id = '50000000-0000-4000-a000-000000000001'
const report = '60000000-0000-4000-a000-000000000001'
const photo = '60000000-0000-4000-a000-000000000002'
const work = {
  files: [
    {
      id: report,
      position: 1,
      file_name: 'Отчёт Омарова.pdf',
      mime_type: 'application/pdf',
      size_bytes: 10,
      storage_path: `${id}/${report}.pdf`,
    },
    // This viewer may not know what the student has called it.
    {
      id: photo,
      position: 2,
      file_name: null as string | null,
      mime_type: 'image/jpeg',
      size_bytes: 10,
      storage_path: `${id}/${photo}.jpg`,
    },
  ],
}

type Signed = { data: { signedUrl: string } | null; error: Error | null }
type SignedPage = { data: { path: string | null; signedUrl: string | null }[] | null; error: Error | null }
const db = mockDb()
const createSignedUrl = vi.fn<(path: string, seconds: number, options?: unknown) => Promise<Signed>>()
const createSignedUrls = vi.fn<(paths: string[], seconds: number) => Promise<SignedPage>>()
const requireViewer = vi.fn<() => Promise<unknown>>()
const bucket = vi.fn<(name: string) => object>(() => ({ createSignedUrl, createSignedUrls }))
const client = { ...db.client, storage: { from: bucket } }

vi.mock('next/server', () => ({ after: () => {} }))
vi.mock('next/cache', () => ({ refresh: () => {} }))
vi.mock('next/navigation', () => ({ redirect: () => {} }))
vi.mock('@/features/analytics/track', () => ({ track: async () => {} }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: () => {} }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }))

const { getPublicWorkFileUrl, getWorkFileUrl } = await import('@/features/works/actions')
const { signPaths } = await import('@/features/works/sign')

const GONE = { ok: false, error: { key: 'errors.fileUnavailable' } }

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
  requireViewer.mockResolvedValue({ id: 'me', role: 'student' })
  db.rpc.mockReturnValue({ data: work })
  createSignedUrl.mockImplementation(async (path) => ({
    data: { signedUrl: `https://files.test/${path}?token=1` },
    error: null,
  }))
})

describe.each([
  { name: 'getWorkFileUrl', ask: getWorkFileUrl, rpc: 'get_work', sessions: 1 },
  { name: 'getPublicWorkFileUrl', ask: getPublicWorkFileUrl, rpc: 'showcase_work', sessions: 0 },
])('$name', ({ ask, rpc, sessions }) => {
  /** The name under which the browser saves it */
  const saved = async (fileId: string) => {
    const answer = await ask({ workId: id, fileId, download: true })
    return answer.ok && new URL(answer.data.url).searchParams.get('download')
  }

  it(`asks ${rpc} and no table, ${sessions ? 'for the person of the session' : 'and needs no session'}`, async () => {
    const answer = await ask({ workId: id, fileId: report })
    expect(answer).toEqual({ ok: true, data: { url: `https://files.test/${id}/${report}.pdf?token=1` } })
    expect(db.rpc.mock.calls).toEqual([[rpc, { p_work_id: id }]])
    expect(db.queries).toEqual([])
    expect(requireViewer).toHaveBeenCalledTimes(sessions)
    expect(bucket).toHaveBeenCalledWith('work-files')
    // Ten minutes, and no option of the library: it would encode the name twice.
    expect(createSignedUrl.mock.calls).toEqual([[`${id}/${report}.pdf`, 600]])
  })

  it('saves the file under its own name only for those who may read that name', async () => {
    expect(await saved(report)).toBe('Отчёт Омарова.pdf')
    expect(await saved(photo)).toBe('qadam-file-2.jpg')
  })

  it('the name ends as the stored type does, whatever the row says', async () => {
    for (const [file_name, name] of [
      ['отчёт.exe', 'отчёт.exe.pdf'],
      ['../../отчёт.html', 'отчёт.html.pdf'],
      ['план & «итог» #1.pdf', 'план & «итог» #1.pdf'],
    ]) {
      db.rpc.mockReturnValue({ data: { files: [{ ...work.files[0], file_name }] } })
      expect(await saved(report)).toBe(name)
    }
  })

  it('a work that is not for this person, a file of another work and a lost object read the same', async () => {
    db.rpc.mockReturnValue({ data: null })
    expect(await ask({ workId: id, fileId: report })).toEqual(GONE)
    db.rpc.mockReturnValue({ data: { files: [] } })
    expect(await ask({ workId: id, fileId: report })).toEqual(GONE)
    expect(createSignedUrl).not.toHaveBeenCalled()

    db.rpc.mockReturnValue({ data: work })
    createSignedUrl.mockResolvedValue({ data: null, error: new Error(`Object not found: ${id}/${report}.pdf`) })
    expect(await ask({ workId: id, fileId: report })).toEqual(GONE)
    // The path is in the message of Storage, and in no log
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'works.sign', code: 'Error' }]])
  })

  it('refuses what is no id before the database is asked, and says when the database did not answer', async () => {
    expect(await ask({ workId: 'x', fileId: report })).toMatchObject({ error: { key: 'errors.invalid_input' } })
    expect(db.rpc).not.toHaveBeenCalled()
    db.rpc.mockReturnValue(refused('fetch failed', ''))
    expect(await ask({ workId: id, fileId: report })).toEqual({ ok: false, error: { key: 'errors.generic' } })
  })
})

describe('signPaths', () => {
  const sign = (paths: (string | null)[]) => signPaths(client as never, paths)

  it('signs all covers of a page in one call for an hour, each once, and leaves out what is gone', async () => {
    createSignedUrls.mockResolvedValue({
      data: [
        { path: 'a.jpg', signedUrl: 'https://files.test/a.jpg?token=1' },
        { path: 'gone.jpg', signedUrl: null },
      ],
      error: null,
    })
    expect(await sign(['a.jpg', null, 'gone.jpg', 'a.jpg'])).toEqual(
      new Map([['a.jpg', 'https://files.test/a.jpg?token=1']]),
    )
    expect(createSignedUrls.mock.calls).toEqual([[['a.jpg', 'gone.jpg'], 3600]])
  })

  it('a page without covers asks nobody, and one whose covers cannot be signed is shown without them', async () => {
    expect(await sign([null, null])).toEqual(new Map())
    expect(createSignedUrls).not.toHaveBeenCalled()
    createSignedUrls.mockResolvedValue({ data: null, error: new Error('no answer') })
    expect(await sign(['a.jpg'])).toEqual(new Map())
  })
})
