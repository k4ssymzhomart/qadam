// The seals of partners on a certificate (P7 §5.8) [F4.2]: PNG or JPEG files that everybody may read, in the bucket
// `partner-assets`. A certificate is valid without them, so none of them may hold up or break a download.
import 'server-only'
import { inflateSync } from 'node:zlib'
import type { PDFDocument, PDFImage } from 'pdf-lib'

const WITHIN_MS = 3_000
/** An instance of the function draws many certificates of one school. */
const KEPT_MS = 10 * 60_000
const kept = new Map<string, { file: Uint8Array; until: number }>()

const addressOf = (path: string) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/partner-assets/${encodeURI(path)}`

/** `null`: there is no such file. Throws when nobody can say so now. */
async function fetchSeal(path: string): Promise<Uint8Array | null> {
  const known = kept.get(path)
  if (known && known.until > Date.now()) return known.file
  const response = await fetch(addressOf(path), { cache: 'no-store', signal: AbortSignal.timeout(WITHIN_MS) })
  // For a file that does not exist Storage says 400.
  if (response.status >= 500 || response.status === 429) throw new Error(String(response.status))
  if (!response.ok) return null
  const file = new Uint8Array(await response.arrayBuffer())
  kept.set(path, { file, until: Date.now() + KEPT_MS })
  return file
}

/**
 * The files in the order of the paths, without those that are missing. `complete` is false when a seal may exist but did not
 * come in time: such a certificate is good to read and too poor to be kept.
 */
export async function loadSeals(paths: string[]): Promise<{ files: Uint8Array[]; complete: boolean }> {
  const answers = await Promise.allSettled(paths.map(fetchSeal))
  const failed = answers.filter((answer) => answer.status === 'rejected').length
  if (failed > 0) console.error({ scope: 'certificates.seals', code: 'not_loaded', count: failed })
  return {
    files: answers.flatMap((answer) => (answer.status === 'fulfilled' && answer.value) || []),
    complete: failed === 0,
  }
}

const startsWith = (file: Uint8Array, bytes: number[]) => bytes.every((byte, i) => file[i] === byte)

/** 4000 × 4000: a second of work and 200 MB of memory. A seal needs a hundredth of that. */
const MOST_PIXELS = 16_000_000
/** The signature and IHDR, which says the size */
const HEAD = 33
const PARTS = new Set(['PLTE', 'tRNS', 'IDAT', 'IEND'])

/**
 * Only the parts that make up the picture. Throws at a PNG that is too large, cut off or damaged: pdf-lib would look forever
 * for the end of its data, as it does with some of the texts that a PNG can carry.
 */
function pictureOf(file: Uint8Array): Uint8Array {
  const png = Buffer.from(file.buffer, file.byteOffset, file.byteLength)
  const pixels = png.readUInt32BE(16) * png.readUInt32BE(20)
  if (png.toString('latin1', 12, 16) !== 'IHDR' || pixels > MOST_PIXELS) throw new Error('not readable')
  const parts = [png.subarray(0, HEAD)]
  const packed: Buffer[] = []
  for (let at = HEAD, type = ''; type !== 'IEND' && at < png.length;) {
    const end = at + 12 + png.readUInt32BE(at)
    type = png.toString('latin1', at + 4, at + 8)
    if (PARTS.has(type)) parts.push(png.subarray(at, end))
    if (type === 'IDAT') packed.push(png.subarray(at + 8, end - 4))
    at = end
  }
  inflateSync(Buffer.concat(packed), { maxOutputLength: 9 * MOST_PIXELS })
  return Buffer.concat(parts)
}

/** Null when this is no picture that a PDF can show */
export async function embedSeal(doc: PDFDocument, file: Uint8Array): Promise<PDFImage | null> {
  try {
    // A copy of its own for a JPEG: pdf-lib reads one from the start of the memory that it lies in.
    const image = startsWith(file, [0x89, 0x50, 0x4e, 0x47])
      ? await doc.embedPng(pictureOf(file))
      : startsWith(file, [0xff, 0xd8, 0xff]) && (await doc.embedJpg(new Uint8Array(file)))
    if (image && image.width > 0 && image.height > 0) return image
  } catch {
    // Not readable, like a file of another kind
  }
  console.error({ scope: 'certificates.seals', code: 'not_readable' })
  return null
}
