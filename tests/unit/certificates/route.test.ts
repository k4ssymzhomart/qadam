// @vitest-environment node
// GET /api/certificates/[code]/pdf (P7-S1). Whom the database shows a certificate is covered by pgTAP; here the answer is given.
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { GET } from '@/app/api/certificates/[code]/pdf/route'
import type { Locale } from '@/i18n/locales'
import type { CertificatePdfInput } from '@/lib/pdf/certificate'
import { PdfFontsMissing } from '@/lib/pdf/fonts'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { callOf, mockDb, type Answer } from '../export/mock-db'
import { readPdf } from '../export/read-pdf'
import { certificateRow, MARK, SECRETS } from '../pdf/certificates'
import { left } from './tables'

const world = vi.hoisted(() => ({
  render: vi.fn(),
  viewerClient: vi.fn(),
  secretClient: vi.fn(),
  messages: vi.fn(),
  record: vi.fn(),
  cookie: undefined as string | undefined,
}))
vi.mock('@/lib/pdf/certificate', () => ({ renderCertificatePdf: world.render }))
vi.mock('@/lib/supabase/server', () => ({ createClient: world.viewerClient }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: world.secretClient }))
vi.mock('@/features/analytics/errors', () => ({ recordServerError: world.record }))
vi.mock('next-intl/server', () => ({ getMessages: world.messages }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'NEXT_LOCALE' ? { name, value: world.cookie } : undefined),
  }),
}))

const CODE = 'QDM-7F3K-9X2M'
const HOLDER = 'id-of-the-holder'
const FOLDER = `${HOLDER}/${CODE}/`
const COLUMNS = 'id, code, kind, status, recipient_id, title, recipient_name, hours, snapshot, issued_at, pdf_path'
const PAGE = { accept: 'text/html,application/xhtml+xml' }
const pdf = (text: string) => new TextEncoder().encode(`%PDF-1.7 ${text}`)

type Files = Map<string, Uint8Array>
type Stored = { data: unknown; error: unknown }
/** The bucket `certificates`, with the answers of the real one */
const bucketOf = (files: Files) => ({
  download: vi.fn(async (path: string): Promise<Stored> => {
    const file = files.get(path)
    const missing = { name: 'StorageApiError', code: 'NoSuchKey', status: 400, message: `not found: ${path}` }
    return file ? { data: new Blob([new Uint8Array(file)]), error: null } : { data: null, error: missing }
  }),
  upload: vi.fn<(path: string, bytes: Uint8Array, options: object) => Promise<Stored>>(async (path, bytes) => {
    files.set(path, bytes)
    return { data: { path }, error: null }
  }),
  remove: vi.fn(async (paths: string[]): Promise<Stored> => {
    paths.forEach((path) => files.delete(path))
    return { data: [], error: null }
  }),
})

let row: ReturnType<typeof certificateRow>
/** Whether the database shows the row to the viewer */
let shown: boolean
let viewer: string | null
let account: Locale | null
let refusal: Answer | null
let files: Files
let bucket: ReturnType<typeof bucketOf>
let db: ReturnType<typeof mockDb>
/** What the secret key changes in the table, and what had been read before it was used */
let secret: ReturnType<typeof mockDb>
let readBefore: string[]
let log: MockInstance<typeof console.error>
const fetched = vi.fn<(url: string) => Promise<Response>>()

beforeEach(() => {
  row = certificateRow()
  shown = true
  viewer = HOLDER
  account = 'ru'
  refusal = null
  world.cookie = undefined
  files = new Map()
  bucket = bucketOf(files)
  readBefore = []
  db = mockDb((query) => {
    if (query.from === 'profiles') return { data: account && { locale: account } }
    return refusal ?? { data: structuredClone((shown && left([row], query)[0]) || null) }
  })
  secret = mockDb((query) => {
    const rows = left([row], query)
    for (const one of rows) Object.assign(one, callOf(query, 'update')?.[0])
    return { data: rows.map(({ id }) => ({ id })) }
  })
  world.viewerClient.mockReset().mockImplementation(async () => ({
    auth: { getClaims: async () => ({ data: viewer && { claims: { sub: viewer } }, error: null }) },
    from: db.client.from,
  }))
  world.secretClient.mockReset().mockImplementation(() => {
    readBefore = db.names()
    return { from: secret.client.from, storage: { from: (name: string) => (name === 'certificates' ? bucket : null) } }
  })
  world.messages.mockReset().mockImplementation(async ({ locale }: { locale: Locale }) => ({ ru, kk, en })[locale])
  world.render.mockReset().mockImplementation(async ({ lang }: CertificatePdfInput) => pdf(`${lang}, drawn`))
  world.record.mockReset().mockResolvedValue(undefined)
  fetched.mockReset().mockImplementation(async () => new Response('', { status: 400 }))
  vi.stubGlobal('fetch', fetched)
  vi.stubEnv('VERCEL_ENV', '')
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://qadam.example')
  log = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  // Whatever goes wrong, no person, title or code gets into the log.
  const logged = log.mock.calls.map((call) => JSON.stringify(call) + String(call[0]?.message ?? '')).join('\n')
  expect(logged).not.toMatch(/Сейткали|макулатур|7F3K|id-of-the-holder/)
  log.mockRestore()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const get = (query = '', { code = CODE, headers = {} as Record<string, string> } = {}) =>
  GET(new Request(`https://qadam.example/api/certificates/${code}/pdf${query}`, { headers }), {
    params: Promise.resolve({ code }),
  })
const textOf = async (response: Response) => {
  expect(response.status).toBe(200)
  expect(world.record).not.toHaveBeenCalled()
  return response.text()
}
/** What /admin counts: the error, and the pattern of the route instead of its address */
const failure = [expect.anything(), { routePath: '/api/certificates/[code]/pdf/route', routeType: 'route' }]
/** There is a file already, and the row says so. */
const kept = (lang: Locale = 'ru', bytes = pdf(`${lang}, kept`)) => {
  row.pdf_path = FOLDER
  files.set(`${FOLDER}${lang}.pdf`, bytes)
}
const drawnIn = () => world.render.mock.calls.map(([input]) => (input as CertificatePdfInput).lang)
const codes = () => log.mock.calls.map(([entry]) => `${entry.scope}/${entry.code}`)
const seal = (name: string) =>
  void (row = certificateRow({}, { partners: [{ slug: 'binom', seal_path: `binom/${name}.png` }] }))

describe('who gets it', () => {
  it.each<[string, () => Parameters<typeof get>[1] | void, number, string]>([
    ['the code is none', () => ({ code: 'hello' }), 404, 'Not found'],
    ['there is no such certificate', () => ({ code: 'QDM-0000-0000' }), 404, 'Not found'],
    ['it belongs to somebody else', () => void (shown = false), 404, 'Not found'],
    ['it was revoked', () => void (row.status = 'revoked'), 410, 'Gone'],
    ['the account is deleted', () => void (row.recipient_id = null), 410, 'Gone'],
    ['nobody is signed in', () => void (viewer = null), 401, 'Unauthorized'],
    ['nobody is signed in, in a browser', () => ((viewer = null), { headers: PAGE }), 303, ''],
    [
      'the database does not answer',
      () => void (refusal = { error: { code: '57014', message: `${CODE} Сейткали` } }),
      503,
      'Unavailable',
    ],
  ])('nobody when %s, and the secret key and the kept file are not touched', async (_when, given, status, text) => {
    kept()
    const options = given() ?? {}
    const response = await get('', options)
    expect([response.status, await response.text()]).toEqual([status, text])
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(world.secretClient).not.toHaveBeenCalled()
    expect(bucket.download).not.toHaveBeenCalled()
    expect(world.render).not.toHaveBeenCalled()
    expect(world.record.mock.calls).toEqual(status === 503 ? [failure] : [])
  })

  it('answers the same for «not yours» and «does not exist»', async () => {
    const whole = async (response: Response) => [response.status, [...response.headers], await response.text()]
    const unknown = await whole(await get('', { code: 'QDM-0000-0000' }))
    shown = false
    expect(await whole(await get())).toEqual(unknown)
  })

  it('asks nobody about a code that is none', async () => {
    await get('', { code: '<script>' })
    expect(world.viewerClient).not.toHaveBeenCalled()
  })

  it.each([
    ['', '/api/certificates/QDM-7F3K-9X2M/pdf'],
    ['?lang=kk', '/api/certificates/QDM-7F3K-9X2M/pdf?lang=kk'],
    ['?lang=//evil.test&next=/admin', '/api/certificates/QDM-7F3K-9X2M/pdf'],
  ])('leads through the sign-in back to the file (%s)', async (query, next) => {
    viewer = null
    const response = await get(query, { code: 'qdm 7f3k 9x2m', headers: PAGE })
    expect(response.headers.get('Location')).toBe(`/login?next=${encodeURIComponent(next)}`)
    expect(db.asked).toEqual([])
  })

  it('reads the row as the viewer before the secret key is used, and never the mark', async () => {
    await get()
    expect(readBefore).toContain('certificates')
    const [query] = db.asked
    expect(query!.calls).toEqual([['select', COLUMNS], ['eq', 'code', CODE], ['maybeSingle']])
    expect(COLUMNS).not.toMatch(/grade|\*/)
  })
})

describe('the file', () => {
  it('is drawn, sent as a PDF with the code as its name, and kept', async () => {
    const response = await get('', { code: 'qdm 7f3k 9x2m' })
    expect(Object.fromEntries(response.headers)).toEqual({
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex, nofollow',
      'content-type': 'application/pdf',
      'content-disposition': 'inline; filename="QDM-7F3K-9X2M.pdf"',
    })
    const text = await textOf(response)
    expect(text).toMatch(/^%PDF-/)
    expect([...files]).toEqual([[`${FOLDER}ru.pdf`, new TextEncoder().encode(text)]])
    expect(bucket.upload.mock.calls[0]![2]).toEqual({ upsert: true, contentType: 'application/pdf' })
    expect(row.pdf_path).toBe(FOLDER)
    expect(log).not.toHaveBeenCalled()
  })

  it('is not drawn a second time', async () => {
    const first = await textOf(await get())
    expect(await textOf(await get())).toBe(first)
    expect(drawnIn()).toEqual(['ru'])
  })

  it('is kept once for each language', async () => {
    kept('ru')
    expect(await textOf(await get('?lang=kk'))).toMatch(/^%PDF-1.7 kk, drawn$/)
    expect(await textOf(await get('?lang=ru'))).toBe('%PDF-1.7 ru, kept')
    expect([...files.keys()]).toEqual([`${FOLDER}ru.pdf`, `${FOLDER}kk.pdf`])
    // The first one in a language finds no file, and that is no fault.
    expect(log).not.toHaveBeenCalled()
  })

  it('comes to two people who ask at the same moment', async () => {
    let come = 0
    let open = () => {}
    const both = new Promise<void>((resolve) => (open = resolve))
    bucket.upload.mockImplementation(async (path, bytes) => {
      if (++come === 2) open()
      await both
      files.set(path, bytes)
      return { data: { path }, error: null }
    })
    const [one, other] = await Promise.all([get(), get()])
    expect(await textOf(one!)).toBe(await textOf(other!))
    expect(files.size).toBe(1)
    expect(row.pdf_path).toBe(FOLDER)
    expect(log).not.toHaveBeenCalled()
  })

  it.each<[string, { query?: string; cookie?: string; own?: Locale | null }, Locale]>([
    ['that is asked for', { query: '?lang=en', cookie: 'kk', own: 'kk' }, 'en'],
    ['of the app', { cookie: 'kk', own: 'en' }, 'kk'],
    ['of the account', { own: 'en' }, 'en'],
    ['of the account when the others are none', { query: '?lang=de', cookie: 'xx', own: 'kk' }, 'kk'],
    ['Russian when nothing is known', { own: null }, 'ru'],
  ])('is in the language %s', async (_which, { query, cookie, own }, lang) => {
    world.cookie = cookie
    account = own ?? null
    await get(query)
    expect(drawnIn()).toEqual([lang])
    expect([...files.keys()]).toEqual([`${FOLDER}${lang}.pdf`])
    for (const { calls } of db.asked.filter(({ from }) => from === 'profiles'))
      expect(calls.slice(0, 2)).toEqual([
        ['select', 'locale'],
        ['eq', 'id', HOLDER],
      ])
  })

  it('leads to the public page of the live site', async () => {
    await get()
    expect(world.render.mock.calls[0]![0]).toMatchObject({
      verifyUrl: 'https://qadam.example/verify/QDM-7F3K-9X2M',
      verify: 'Проверить подлинность: qadam.example/verify/QDM-7F3K-9X2M',
    })
  })
})

describe('whatever fails, a valid certificate comes', () => {
  const unwell = (name: string, more = {}): Stored => ({ data: null, error: { name, message: FOLDER, ...more } })

  it.each<[string, () => void, string[]]>([
    [
      'the cache has a fault',
      () => void bucket.download.mockResolvedValue(unwell('StorageApiError', { status: 503, code: 'SlowDown' })),
      ['certificates.cache.read/SlowDown'],
    ],
    [
      'the cache breaks off',
      () => void bucket.download.mockRejectedValue(new TypeError(FOLDER)),
      ['certificates.cache.read/TypeError'],
    ],
    ['the kept file is a page with an error', () => kept('ru', new TextEncoder().encode('<html>502</html>')), []],
    ['the kept file is empty', () => kept('ru', new Uint8Array()), []],
    ['the kept file was removed', () => void files.clear(), []],
  ])('when %s: it is drawn again and replaced', async (_when, given, logged) => {
    kept()
    given()
    const text = await textOf(await get())
    expect(text).toMatch(/^%PDF-1.7 ru, drawn$/)
    expect(new TextDecoder().decode(files.get(`${FOLDER}ru.pdf`))).toBe(text)
    expect(codes()).toEqual(logged)
  })

  it.each<[string, () => void, string]>([
    [
      'the file cannot be kept',
      () => void bucket.upload.mockResolvedValue(unwell('StorageApiError', { status: 413, code: 'EntityTooLarge' })),
      'certificates.cache.keep/EntityTooLarge',
    ],
    [
      'keeping it breaks off',
      () => void bucket.upload.mockRejectedValue(new TypeError(FOLDER)),
      'certificates.cache.keep/TypeError',
    ],
    [
      'there is no secret key',
      () =>
        void world.secretClient.mockImplementation(() => {
          throw new Error('supabaseKey is required.')
        }),
      'certificates.cache/no_client',
    ],
  ])('when %s: it comes, and the row does not promise a file', async (_when, given, logged) => {
    given()
    expect(await textOf(await get())).toMatch(/^%PDF-/)
    expect(row.pdf_path).toBeNull()
    expect(codes()).toEqual([logged])
  })

  it('when the row cannot be written: it comes, and is drawn again the next time', async () => {
    secret = mockDb(() => ({ error: { code: '57014', message: FOLDER } }))
    expect(await textOf(await get())).toMatch(/^%PDF-/)
    expect(await textOf(await get())).toMatch(/^%PDF-/)
    expect(drawnIn()).toHaveLength(2)
    expect(codes()).toEqual(['certificates.cache.mark/57014', 'certificates.cache.mark/57014'])
  })

  it('when Storage never answers: six seconds later', async () => {
    vi.useFakeTimers()
    kept()
    bucket.download.mockReturnValue(new Promise(() => {}))
    bucket.upload.mockReturnValue(new Promise(() => {}))
    const answer = get()
    await vi.advanceTimersByTimeAsync(6_000)
    expect(await textOf(await answer)).toMatch(/^%PDF-1.7 ru, drawn$/)
    expect(codes()).toEqual(['certificates.cache.read/timeout', 'certificates.cache.keep/timeout'])
  })

  it('when a seal does not exist: without it, and it is kept', async () => {
    seal('gone')
    expect(await textOf(await get())).toMatch(/^%PDF-/)
    expect(world.render.mock.calls[0]![0]).toMatchObject({ seals: [] })
    expect(files.size).toBe(1)
    expect(log).not.toHaveBeenCalled()
  })

  it('when a seal does not come in time: without it this time, and with it the next time', async () => {
    seal('late')
    fetched.mockRejectedValueOnce(new DOMException('The operation timed out', 'TimeoutError'))
    expect(await textOf(await get())).toMatch(/^%PDF-/)
    expect(files.size).toBe(0)
    expect(row.pdf_path).toBeNull()
    expect(codes()).toEqual(['certificates.seals/not_loaded'])

    fetched.mockResolvedValueOnce(new Response(new Uint8Array([1, 2])))
    await textOf(await get())
    expect(world.render.mock.calls.map(([{ seals }]) => seals)).toEqual([[], [new Uint8Array([1, 2])]])
    expect(files.size).toBe(1)
  })
})

describe('a certificate that is no longer valid', () => {
  it('is not left in the cache when it was revoked while it was being drawn', async () => {
    world.render.mockImplementationOnce(async () => {
      // Whoever revokes it empties the folder, and there is nothing in it yet.
      row.status = 'revoked'
      files.clear()
      return pdf('too late')
    })
    expect((await get()).status).toBe(200)
    expect(files.size).toBe(0)
    expect(row.pdf_path).toBeNull()
    expect((await get()).status).toBe(410)
  })

  it('is not left there either when the account was deleted meanwhile', async () => {
    world.render.mockImplementationOnce(async () => {
      row.recipient_id = null
      return pdf('too late')
    })
    await get()
    expect(files.size).toBe(0)
    expect(row.pdf_path).toBeNull()
  })

  it('comes again when it is valid again', async () => {
    kept()
    row.status = 'revoked'
    files.clear()
    expect((await get()).status).toBe(410)
    row.status = 'issued'
    expect(await textOf(await get())).toMatch(/^%PDF-1.7 ru, drawn$/)
    expect(files.size).toBe(1)
  })
})

describe('on a preview', () => {
  it('neither reads nor keeps a file: they belong to the live site, which has the same database', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('VERCEL_BRANCH_URL', 'qadam-git-branch.example')
    kept()
    expect(await textOf(await get())).toMatch(/^%PDF-1.7 ru, drawn$/)
    expect(world.secretClient).not.toHaveBeenCalled()
    expect(world.render.mock.calls[0]![0].verifyUrl).toBe('https://qadam-git-branch.example/verify/QDM-7F3K-9X2M')
  })
})

describe('when it cannot be drawn', () => {
  it.each<[string, () => void, number, string]>([
    [
      'fonts are missing',
      () => void world.render.mockRejectedValue(new PdfFontsMissing('ENOENT')),
      503,
      'certificates.pdf/fonts_missing',
    ],
    [
      'something breaks',
      () => void world.render.mockRejectedValue(new RangeError(`${CODE} Сейткали Сбор макулатуры`)),
      500,
      'certificates.pdf/RangeError',
    ],
    [
      'a text is missing',
      () => {
        const pdf = { ...ru.certificates.pdf, lead: undefined }
        world.messages.mockResolvedValue({ ...ru, certificates: { ...ru.certificates, pdf } })
      },
      500,
      'certificates.pdf/Error',
    ],
  ])('says so and keeps nothing: %s', async (_when, given, status, logged) => {
    given()
    const response = await get()
    expect([response.status, await response.text()]).toEqual([status, status === 503 ? 'Unavailable' : 'Error'])
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(files.size).toBe(0)
    expect(codes()).toEqual([logged])
    expect(world.record.mock.calls).toEqual([failure])
  })
})

describe('the mark (R6)', () => {
  it('is on no certificate, even if the row and the snapshot carried it', async () => {
    const real = await vi.importActual<typeof import('@/lib/pdf/certificate')>('@/lib/pdf/certificate')
    world.render.mockImplementation(real.renderCertificatePdf)
    row = certificateRow({ kind: 'project_defense' }, { defended_on: '2026-12-12' })
    for (const secret of [MARK, ...SECRETS]) expect(JSON.stringify(row)).toContain(secret)

    const bytes = new Uint8Array(await (await get('?lang=ru')).arrayBuffer())
    const { pagesWith } = await readPdf(bytes)
    expect(pagesWith('Сейткали Аружан Ерланқызы')).toEqual([0])
    expect(pagesWith('Дата защиты: 12 декабря 2026 г.')).toEqual([0])
    for (const secret of [MARK, ...SECRETS]) expect(pagesWith(secret, { part: true }), secret).toEqual([])
  })
})
