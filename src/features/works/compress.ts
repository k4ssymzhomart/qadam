'use client'
// Photos are made smaller in the browser (P4 §5.4). What leaves it is always a new JPEG: the original also says where and
// with which phone it was taken (N9).
import { IMAGE_MAX_SIDE } from '@/config/limits'

const JPEG = 'image/jpeg'
const QUALITY = 0.8
/** Segments that talk about a photo instead of showing it: EXIF and XMP, Photoshop's notes, a comment */
const NOTES = [0xe1, 0xed, 0xfe]

/** This browser cannot turn the file into a JPEG. Any other error means that the library itself did not load. */
export class PhotoError extends Error {}

/**
 * The photo as a JPEG whose long side is at most `maxSide`: turned the right way up, white where it was transparent,
 * without EXIF, GPS and its name. Rejects with a `PhotoError` rather than give the original back.
 */
export async function compressImage(file: Blob, maxSide: number = IMAGE_MAX_SIDE): Promise<Blob> {
  const { default: Compressor } = await import('compressorjs')
  const result = await new Promise<Blob>((resolve, reject) => {
    new Compressor(file, {
      maxWidth: maxSide,
      maxHeight: maxSide,
      quality: QUALITY,
      mimeType: JPEG,
      strict: false, // `true` returns the original when the new JPEG is not smaller
      retainExif: false,
      // Browsers turn a photo by its EXIF themselves; the library would first copy the whole file into a string
      checkOrientation: false,
      success: resolve,
      error: () => reject(new PhotoError()),
    })
  })
  // It returns the original all the same where reading a canvas is not exact: Brave, Firefox and Safari in private windows
  const usable = result !== file && result.type === JPEG
  return withoutNotes(usable ? result : await drawJpeg(file, maxSide))
}

/** Safari writes some EXIF of its own into every JPEG (its size and colour space). Without it nobody has to wonder. */
async function withoutNotes(jpeg: Blob): Promise<Blob> {
  const bytes = new DataView(await jpeg.arrayBuffer())
  const parts = [jpeg.slice(0, 2)]
  let at = 2
  // One segment follows the other, up to the picture itself (FF DA)
  while (at + 4 <= bytes.byteLength && bytes.getUint8(at) === 0xff && bytes.getUint8(at + 1) !== 0xda) {
    const end = at + 2 + bytes.getUint16(at + 2)
    if (!NOTES.includes(bytes.getUint8(at + 1))) parts.push(jpeg.slice(at, end))
    at = end
  }
  return new Blob([...parts, jpeg.slice(at)], { type: JPEG })
}

/** The same without the library, for browsers that add a little noise to what a page reads from a canvas. */
async function drawJpeg(file: Blob, maxSide: number): Promise<Blob> {
  if (!canvasTellsTheTruth()) throw new PhotoError()
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    const scale = Math.min(1, maxSide / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d')!
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, JPEG, QUALITY))
    if (jpeg?.type !== JPEG) throw new PhotoError()
    return jpeg
  } catch {
    throw new PhotoError()
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** False where a page reads white or random pixels instead of the picture (Tor, Firefox with `resistFingerprinting`). */
export function canvasTellsTheTruth(): boolean {
  const colour = [40, 90, 160, 255]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const context = canvas.getContext('2d')
  if (!context) return false
  context.fillStyle = `rgb(${colour.slice(0, 3).join(' ')})`
  context.fillRect(0, 0, 16, 16)
  const { data } = context.getImageData(0, 0, 16, 16)
  const wrong = data.reduce((sum, value, i) => sum + Math.abs(value - colour[i % 4]!), 0)
  return wrong / data.length < 16
}
