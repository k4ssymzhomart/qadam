import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { downloadExport, fileNameOf } from '@/features/export/download'

const NAMES = `attachment; filename="qadam-portfolio-2026-12-14.pdf"; filename*=UTF-8''%D2%9A%D0%B0%D0%B4%D0%B0%D0%BC-2026-12-14.pdf`
const FILE = () => new Response('%PDF', { headers: { 'Content-Disposition': NAMES } })
const refused = (body: BodyInit, status = 403) => new Response(body, { status })

/** What the browser is asked to save, and whether the link stood in the page at that moment */
const saved: { name: string; href: string; inPage: boolean; text: Promise<string> }[] = []
const files = new Map<string, Blob>()
const fetched = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetched)
  URL.createObjectURL = vi.fn((file: Blob) => {
    files.set(`blob:${files.size}`, file)
    return `blob:${files.size - 1}`
  })
  URL.revokeObjectURL = vi.fn((url: string) => void files.delete(url))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    const file = files.get(this.href)!
    saved.push({ name: this.download, href: this.href, inPage: document.body.contains(this), text: file.text() })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  fetched.mockReset()
  saved.length = 0
  files.clear()
})

describe('the name of a file', () => {
  it('is the one in the language of the reader, else the plain one', () => {
    expect(fileNameOf(NAMES)).toBe('Қадам-2026-12-14.pdf')
    expect(fileNameOf('attachment; filename="a.csv"')).toBe('a.csv')
    expect(fileNameOf(`attachment; filename="a.csv"; filename*=UTF-8''%E0%A4%A`)).toBe('a.csv')
    for (const none of [null, '', 'inline', 'attachment']) expect(fileNameOf(none)).toBeNull()
  })
})

describe('downloadExport', () => {
  it('saves the answer from a link in the page, which Safari needs, and frees it a while later', async () => {
    fetched.mockResolvedValue(FILE())
    expect(await downloadExport('/api/export/portfolio?format=pdf')).toEqual({ ok: true, data: undefined })
    expect(fetched).toHaveBeenCalledExactlyOnceWith('/api/export/portfolio?format=pdf', {
      signal: undefined,
      cache: 'no-store',
    })
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ name: 'Қадам-2026-12-14.pdf', href: 'blob:0', inPage: true })
    expect(await saved[0]!.text).toBe('%PDF')
    expect(document.querySelector('a')).toBeNull()
    vi.advanceTimersByTime(30_000)
    expect(files.size).toBe(1)
    vi.advanceTimersByTime(30_000)
    expect(files.size).toBe(0)
  })

  it.each([
    ['a refusal of the route', refused('{"error":"errors.rate_limited"}', 429), 'errors.rate_limited'],
    ['words that are no key of ours', refused('{"error":"<b>no</b>"}'), 'errors.generic'],
    ['a page of the platform', refused('<!doctype html>', 504), 'errors.generic'],
    ['the login page of a hotel network', new Response('<!doctype html>'), 'errors.generic'],
  ])('saves nothing: %s', async (_what, response, key) => {
    fetched.mockResolvedValue(response)
    expect(await downloadExport('/x')).toEqual({ ok: false, error: { key } })
    expect(saved).toEqual([])
  })

  it.each([
    [true, 'errors.load'],
    [false, 'errors.offline'],
  ])('says why nothing came; is there a network: %s', async (onLine, key) => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(onLine)
    fetched.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await downloadExport('/x')).toEqual({ ok: false, error: { key } })
  })

  it('saves nothing once it is no longer wanted, also when the file has already come', async () => {
    const wanted = new AbortController()
    const response = FILE()
    vi.spyOn(response, 'blob').mockImplementation(async () => {
      wanted.abort()
      return new Blob(['%PDF'])
    })
    fetched.mockResolvedValue(response)
    await downloadExport('/x', wanted.signal)
    expect(saved).toEqual([])
  })
})
