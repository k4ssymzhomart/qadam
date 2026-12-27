// @vitest-environment node
import { crc32 } from 'node:zlib'
import { PDFDocument, type PDFImage } from 'pdf-lib'
import sharp, { type Sharp } from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

let log: MockInstance<typeof console.error>
beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('loadSeals', () => {
  const fetched = vi.fn<(url: string, options: RequestInit) => Promise<Response>>()
  const file = (...bytes: number[]) => new Response(new Uint8Array(bytes))
  /** A new instance of the function, which remembers nothing */
  const load = async (paths: string[]) => (await import('@/lib/pdf/seals')).loadSeals(paths)
  beforeEach(() => {
    vi.resetModules()
    fetched.mockReset()
    vi.stubGlobal('fetch', fetched)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.test')
  })

  it('gets the files in the order of the partners, as everybody can: without a key', async () => {
    fetched.mockImplementation(async (url) => file(url.includes('binom') ? 1 : 2))
    const { files, complete } = await load(['binom/seal-1.png', 'bi-group/seal-2.jpg'])
    expect(files).toEqual([new Uint8Array([1]), new Uint8Array([2])])
    expect(complete).toBe(true)
    expect(fetched.mock.calls.map(([url]) => url)).toEqual([
      'https://db.test/storage/v1/object/public/partner-assets/binom/seal-1.png',
      'https://db.test/storage/v1/object/public/partner-assets/bi-group/seal-2.jpg',
    ])
    for (const [, options] of fetched.mock.calls) expect(options.headers).toBeUndefined()
  })

  it('asks for nothing when there are no seals', async () => {
    expect(await load([])).toEqual({ files: [], complete: true })
    expect(fetched).not.toHaveBeenCalled()
  })

  it('remembers a file for ten minutes', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z') })
    fetched.mockImplementation(async () => file(1))
    await load(['a.png'])
    vi.advanceTimersByTime(9 * 60_000)
    expect((await load(['a.png'])).files).toEqual([new Uint8Array([1])])
    expect(fetched).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(2 * 60_000)
    await load(['a.png'])
    expect(fetched).toHaveBeenCalledTimes(2)
  })

  it.each([400, 404])(
    'leaves out a file that does not exist (%i): there is nothing more to wait for',
    async (status) => {
      fetched.mockImplementation(async (url) => (url.endsWith('gone.png') ? new Response('', { status }) : file(7)))
      expect(await load(['gone.png', 'b.png'])).toEqual({ files: [new Uint8Array([7])], complete: true })
      expect(log).not.toHaveBeenCalled()
      // It may be uploaded a minute later.
      await load(['gone.png'])
      expect(fetched).toHaveBeenCalledTimes(3)
    },
  )

  it.each<[string, () => Promise<Response>]>([
    ['Storage has a fault', async () => new Response('', { status: 503 })],
    ['Storage is asked too often', async () => new Response('', { status: 429 })],
    ['there is no connection', () => Promise.reject(new TypeError('fetch failed'))],
    [
      'the connection breaks in the middle',
      async () => new Response(new ReadableStream({ start: (stream) => stream.error(new Error('reset')) })),
    ],
  ])('goes on without a seal when %s, says so, and asks again the next time', async (_what, answer) => {
    fetched.mockImplementation((url) => (url.endsWith('secret-name.png') ? answer() : Promise.resolve(file(7))))
    expect(await load(['secret-name.png', 'b.png'])).toEqual({ files: [new Uint8Array([7])], complete: false })
    expect(log.mock.calls).toEqual([[{ scope: 'certificates.seals', code: 'not_loaded', count: 1 }]])
    fetched.mockImplementation(async () => file(8))
    const { files, complete } = await load(['secret-name.png', 'b.png'])
    expect([files, complete]).toEqual([[new Uint8Array([8]), new Uint8Array([7])], true])
  })

  it('waits three seconds for a seal and no longer', async () => {
    const wait = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(wait.signal)
    fetched.mockImplementation(
      (_url, { signal }) => new Promise((_, no) => signal!.addEventListener('abort', () => no(signal!.reason))),
    )
    const answer = load(['slow.png'])
    await vi.waitFor(() => expect(fetched).toHaveBeenCalled())
    wait.abort()
    expect(await answer).toEqual({ files: [], complete: false })
    expect(timeout).toHaveBeenCalledWith(3000)
  })
})

describe('embedSeal', () => {
  const embed = async (bytes: Uint8Array) => {
    const { embedSeal } = await import('@/lib/pdf/seals')
    return embedSeal(await PDFDocument.create(), new Uint8Array(bytes))
  }
  const seal = () =>
    sharp(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="70" height="50"><rect width="70" height="50" fill="#5B52FF" opacity=".4"/><circle cx="35" cy="25" r="20" fill="none" stroke="#000"/></svg>',
      ),
    )
  const onWhite = () => seal().flatten({ background: '#fff' })
  const chunk = (type: string, data: Buffer) => {
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, sum])
  }
  it.each<[string, () => Sharp]>([
    ['a transparent PNG', () => seal().png()],
    ['a PNG without transparency', () => onWhite().png()],
    ['a PNG with a palette', () => seal().png({ palette: true, colours: 8 })],
    ['a grey PNG', () => onWhite().greyscale().png()],
    ['an interlaced PNG', () => seal().png({ progressive: true })],
    ['a PNG of 16 bits', () => seal().toColourspace('rgb16').png()],
    ['a JPEG', () => onWhite().jpeg()],
    ['a progressive JPEG', () => onWhite().jpeg({ progressive: true })],
    ['a JPEG for print', () => onWhite().toColourspace('cmyk').jpeg()],
  ])('shows %s', async (_what, make) => {
    const image = await embed(await make().toBuffer())
    expect([image?.width, image?.height]).toEqual([70, 50])
    expect(log).not.toHaveBeenCalled()
  })

  it('shows a JPEG that lies in the middle of other memory', async () => {
    const { embedSeal } = await import('@/lib/pdf/seals')
    const jpeg = await onWhite().jpeg().toBuffer()
    const memory = new Uint8Array(Buffer.concat([Buffer.alloc(9, 1), jpeg]))
    expect(await embedSeal(await PDFDocument.create(), memory.subarray(9))).toMatchObject({ width: 70, height: 50 })
  })

  it('gives pdf-lib only the picture in a PNG: with some texts it would never come to an end', async () => {
    const png = await seal().png().toBuffer()
    const text = chunk('iTXt', Buffer.from('XXXXXXXX'))
    const doc = await PDFDocument.create()
    const given = vi.spyOn(doc, 'embedPng').mockResolvedValue({ width: 70, height: 50 } as PDFImage)
    const { embedSeal } = await import('@/lib/pdf/seals')
    await embedSeal(doc, new Uint8Array(Buffer.concat([png.subarray(0, -12), text, png.subarray(-12)])))
    const picture = Buffer.from(given.mock.calls[0]![0] as Uint8Array)
    expect(picture.includes('iTXt')).toBe(false)
    expect(await sharp(picture).raw().toBuffer()).toEqual(await sharp(png).raw().toBuffer())
  })

  it('does not mind bytes after the end of a PNG', async () => {
    const png = await seal().png().toBuffer()
    expect(await embed(Buffer.concat([png, Buffer.from('\n\n')]))).toMatchObject({ width: 70, height: 50 })
  })

  it('leaves out what is no picture, or no whole one, instead of waiting for its end', async () => {
    const png = await seal().png().toBuffer()
    const jpeg = await onWhite().jpeg().toBuffer()
    const large = Buffer.from(png)
    large.writeUInt32BE(1_000_000, 16)
    const empty = Buffer.from(png)
    empty.writeUInt32BE(0, 16)
    const damaged = Buffer.from(png)
    damaged.fill(0xff, 60, 90)
    const files = {
      nothing: Buffer.alloc(0),
      'three bytes': png.subarray(0, 3),
      'the signature of a PNG': png.subarray(0, 8),
      'half a PNG': png.subarray(0, png.length / 2),
      'a PNG without its last bytes': png.subarray(0, png.length - 20),
      'a damaged PNG': damaged,
      'a PNG that says it is huge': large,
      'a PNG that says it has no width': empty,
      'the start of a JPEG': jpeg.subarray(0, 30),
      'a WebP': await seal().webp().toBuffer(),
      'an SVG': Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      'a page that says there is an error': Buffer.from('<!DOCTYPE html><title>502</title>'),
    }
    for (const [what, bytes] of Object.entries(files)) expect(await embed(bytes).then(String), what).toBe('null')
    expect(log).toHaveBeenCalledTimes(Object.keys(files).length)
    expect(log).toHaveBeenLastCalledWith({ scope: 'certificates.seals', code: 'not_readable' })
  })
})
