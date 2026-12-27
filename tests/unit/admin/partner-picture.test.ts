import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Picture } from '@/features/admin/partner-picture'
import { jpeg, png } from './pictures'

// A seal on its way into the bucket (P7-S3) [F4.2]: only a PNG or a JPEG, drawn anew and light, under a name of its own.
// jsdom has no canvas, so the drawing is a stand-in; real files were tried in Chromium and WebKit.
const upload = vi.fn<(path: string, file: Blob, options: object) => Promise<{ error: object | null }>>()
const from = vi.fn(() => ({ upload }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ storage: { from } }) }))
let honest = true
vi.mock('@/features/works/compress', () => ({ canvasTellsTheTruth: () => honest }))
const { readPicture, uploadPicture } = await import('@/features/admin/partner-picture')

const PNG = png()
const JPEG = jpeg()
/** With something behind its end, up to this size */
const file = (bytes: number[], name = 'seal.png', size = 200) =>
  new File([Uint8Array.from([...bytes, ...Array<number>(Math.max(0, size - bytes.length)).fill(7)])], name)
const natural = (width: number, height: number) => {
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(width)
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(height)
}
/** What has been drawn, and how heavy each drawing is by its height */
let drawn: { width: number; height: number; type?: string }[] = []
let weight: (height: number) => number = () => 20 * 1024
let alpha = 255

beforeEach(() => {
  vi.clearAllMocks()
  honest = true
  drawn = []
  weight = () => 20 * 1024
  alpha = 255
  URL.createObjectURL = vi.fn(() => 'blob:seal')
  URL.revokeObjectURL = vi.fn()
  HTMLImageElement.prototype.decode = vi.fn(async () => {})
  natural(800, 800)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({
    drawImage: () => {},
    getImageData: () => ({ data: Uint8ClampedArray.from([90, 90, 90, alpha]) }),
  })) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done, type) {
    drawn.push({ width: this.width, height: this.height, type })
    done(file(type === 'image/png' ? PNG : JPEG, 'drawn', weight(this.height)))
  })
  upload.mockResolvedValue({ error: null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('readPicture', () => {
  it.each([
    ['a PDF called seal.png', file([0x25, 0x50, 0x44, 0x46])],
    ['a WebP called seal.png', file([0x52, 0x49, 0x46, 0x46])],
    ['an empty file', file([], 'seal.png', 0)],
    ['a PNG above 1 MB', file(PNG, 'seal.png', 1024 * 1024 + 1)],
    ['a PNG that has broken off', file(PNG.slice(0, -12), 'seal.png', 0)],
    ['a JPEG that has broken off', file(JPEG.slice(0, -2), 'seal.jpg', 0)],
  ])('refuses %s without opening it', async (_, picked) => {
    expect(await readPicture(picked)).toBeNull()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('goes by what is in the file, not by its name', async () => {
    expect(await readPicture(file(JPEG, 'печать.txt'))).toMatchObject({ type: 'jpg', mime: 'image/jpeg' })
  })

  it('refuses a picture that is broken inside, and lets go of it', async () => {
    HTMLImageElement.prototype.decode = vi.fn(async () => Promise.reject(new DOMException('broken', 'EncodingError')))
    expect(await readPicture(file(PNG))).toBeNull()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:seal')
  })

  it('refuses it where a browser puts noise on every canvas: the seal would be printed like that', async () => {
    honest = false
    expect(await readPicture(file(PNG))).toBeNull()
  })

  it('draws it anew: 400 px high, never larger than it was, never wider than its place', async () => {
    await readPicture(file(PNG))
    natural(120, 90)
    await readPicture(file(PNG))
    natural(3000, 300) // a long logo
    await readPicture(file(PNG))
    expect(drawn.map(({ width, height }) => [width, height])).toEqual([
      [400, 400],
      [120, 90],
      [643, 64],
    ])
  })

  it('keeps a transparent ground as a PNG and makes a JPEG of everything else', async () => {
    alpha = 0
    expect(await readPicture(file(PNG))).toMatchObject({ type: 'png', mime: 'image/png' })
    alpha = 255
    expect(await readPicture(file(PNG))).toMatchObject({ type: 'jpg', mime: 'image/jpeg' })
    expect(drawn.map((one) => one.type)).toEqual(['image/png', 'image/jpeg'])
  })

  it('goes down in size until it is light, and stops at the smallest that still prints well', async () => {
    weight = (height) => (height > 320 ? 90 * 1024 : 50 * 1024)
    expect((await readPicture(file(PNG)))!.blob.size).toBe(50 * 1024)
    expect(drawn.map((one) => one.height)).toEqual([400, 320])
    drawn = []
    weight = () => 200 * 1024
    expect(await readPicture(file(PNG))).not.toBeNull()
    expect(drawn.map((one) => one.height)).toEqual([400, 320, 240])
  })

  it('shows the very picture that will be sent', async () => {
    const picture = (await readPicture(file(PNG)))!
    const shown = await (await fetch(picture.preview)).arrayBuffer()
    expect(new Uint8Array(shown)).toEqual(new Uint8Array(await picture.blob.arrayBuffer()))
  })
})

describe('uploadPicture', () => {
  const picture = { blob: file(PNG), type: 'png', mime: 'image/png', preview: '' } as Picture

  it('gives every file a name of its own, so the seal of an issued certificate stays as it was', async () => {
    const [first, second] = [
      await uploadPicture('bi-group', 'seal', picture),
      await uploadPicture('bi-group', 'seal', picture),
    ]
    expect(first).toMatch(/^bi-group\/seal-[0-9a-f-]{36}\.png$/)
    expect(second).not.toBe(first)
    expect(from).toHaveBeenCalledWith('partner-assets')
    expect(upload).toHaveBeenCalledWith(first, picture.blob, {
      contentType: 'image/png',
      cacheControl: '300',
      upsert: false,
    })
  })

  it('gives no path for a file that was refused or did not get through', async () => {
    upload.mockResolvedValueOnce({ error: { message: 'new row violates row-level security policy' } })
    expect(await uploadPicture('bi-group', 'logo', picture)).toBeNull()
    upload.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    expect(await uploadPicture('bi-group', 'logo', picture)).toBeNull()
  })

  it('gives up after half a minute, because the form cannot be closed while it waits', async () => {
    vi.useFakeTimers()
    upload.mockReturnValue(new Promise(() => {}))
    const sent = vi.fn()
    void uploadPicture('bi-group', 'seal', picture).then(sent)
    await vi.advanceTimersByTimeAsync(29_000)
    expect(sent).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1_500)
    expect(sent).toHaveBeenCalledWith(null)
  })
})
