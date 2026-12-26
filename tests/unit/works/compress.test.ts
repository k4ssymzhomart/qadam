import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A photo leaves the browser as a new JPEG or not at all (P4 §5.4, N9). `Compressor` stands for the library; jsdom has no
// canvas, so the drawing is a stand-in as well.
type Options = { success: (result: Blob) => void; error: () => void } & Record<string, unknown>
const Compressor = vi.fn<(file: Blob, options: Options) => void>()
vi.mock('compressorjs', () => ({
  default: class {
    constructor(file: Blob, options: Options) {
      Compressor(file, options)
    }
  },
}))
const { compressImage, PhotoError } = await import('@/features/works/compress')

const photo = new File(['with GPS'], 'IMG_0412.jpg', { type: 'image/jpeg' })
const segment = (marker: number, text: string) => [0xff, marker, 0, text.length + 2, ...new TextEncoder().encode(text)]
const jpeg = (...parts: number[][]) =>
  new File([Uint8Array.from([0xff, 0xd8, ...parts.flat()])], 'IMG_0412.jpg', { type: 'image/jpeg' })
const answer = (result: Blob) => Compressor.mockImplementation((_, { success }) => success(result))

/** What a page reads from a canvas on which it has painted one colour; `noise` is what the browser adds. */
function canvas(noise: number | null, jpeg: Blob | null = new Blob(['drawn'], { type: 'image/jpeg' })) {
  const context = {
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: () => ({ data: Uint8ClampedArray.from([40, 90, 160, 255], (v) => v - noise!) }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(noise === null ? null : (context as never))
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(jpeg))
  return context
}

beforeEach(() => {
  Compressor.mockReset()
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
  HTMLImageElement.prototype.decode = vi.fn(async () => {})
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(4000)
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(3000)
})
afterEach(() => vi.restoreAllMocks())

describe('compressImage', () => {
  it('asks for a new JPEG of at most 1920 px, also when it is not smaller, and never for the EXIF', async () => {
    answer(new File(['new'], 'IMG_0412.jpg', { type: 'image/jpeg' }))
    const result = await compressImage(photo)
    expect(Compressor.mock.calls[0]![1]).toMatchObject({
      maxWidth: 1920,
      maxHeight: 1920,
      mimeType: 'image/jpeg',
      strict: false,
      retainExif: false,
    })
    expect(await result.text()).toBe('new')
    expect(result.type).toBe('image/jpeg')
    expect(result).not.toBeInstanceOf(File) // its name could travel along

    await compressImage(photo, 1280)
    expect(Compressor.mock.calls[1]![1]).toMatchObject({ maxWidth: 1280, maxHeight: 1280 })
  })

  it('takes out what Safari writes about a photo, and leaves the photo as it is', async () => {
    const [jfif, exif, colours, photoshop, table, comment] = [
      segment(0xe0, 'JFIF'),
      segment(0xe1, 'Exif 1440 x 1920'),
      segment(0xe2, 'ICC_PROFILE'), // without it the colours of an iPhone are wrong
      segment(0xed, 'Photoshop 3.0'),
      segment(0xdb, 'table'),
      segment(0xfe, 'comment'),
    ]
    const picture = [...segment(0xda, 'scan'), 7, 7, ...segment(0xe1, 'only looks like one'), 0xff, 0xd9]
    answer(jpeg(jfif, exif, colours, photoshop, table, comment, picture))
    const result = await compressImage(photo)
    const bytes = async (blob: Blob) => [...new Uint8Array(await blob.arrayBuffer())]
    expect(await bytes(result)).toEqual(await bytes(jpeg(jfif, colours, table, picture)))
  })

  it('refuses what the browser cannot read', async () => {
    Compressor.mockImplementation((_, { error }) => error())
    await expect(compressImage(photo)).rejects.toBeInstanceOf(PhotoError)
  })

  it.each([
    ['the original', photo],
    ['another type', new Blob(['png'], { type: 'image/png' })],
  ])('draws the photo itself when the library returns %s', async (_, returned) => {
    answer(returned)
    const context = canvas(3)
    const result = await compressImage(photo)
    expect(await result.text()).toBe('drawn')
    expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1920, 1440)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo')
  })

  it.each([
    ['there is no canvas', () => canvas(null)],
    ['pages read other pixels than they paint', () => canvas(40)],
    ['no JPEG comes out', () => canvas(0, null)],
    ['a PNG comes out', () => canvas(0, new Blob([], { type: 'image/png' }))],
    [
      'the photo cannot be decoded',
      () => {
        canvas(0)
        HTMLImageElement.prototype.decode = vi.fn().mockRejectedValue(new DOMException('EncodingError'))
      },
    ],
  ])('would rather refuse the photo than send the original: %s', async (_, prepare) => {
    answer(photo)
    prepare()
    await expect(compressImage(photo)).rejects.toBeInstanceOf(PhotoError)
  })
})
