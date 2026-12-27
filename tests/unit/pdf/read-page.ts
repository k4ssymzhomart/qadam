import fontkit from '@pdf-lib/fontkit'
import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream, type PDFStream } from 'pdf-lib'
import { readPdfFonts } from '@/lib/pdf/fonts'

type Cut = { unitsPerEm: number; getGlyph: (id: number) => { advanceWidth: number } }
export type Box = { what: string; left: number; right: number; bottom: number; top: number }

const unpacked = (stream: PDFStream | undefined) =>
  stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : new Uint8Array()

const cuts = readPdfFonts().then(({ regular, semibold, bold }) => {
  const read = (file: Uint8Array) => fontkit.create(file) as unknown as Cut
  return new Map([
    ['Regular', read(regular)],
    ['SemiBold', read(semibold)],
    ['Bold', read(bold)],
  ])
})

/** Where everything stands on the first page: a line of text with its capitals and tails, and each picture */
export async function boxesOf(bytes: Uint8Array): Promise<{ texts: Box[]; pictures: Box[] }> {
  const fonts = await cuts
  const doc = await PDFDocument.load(bytes)
  const contents = doc.getPage(0).node.Contents()
  const streams =
    contents instanceof PDFArray ? contents.asArray().map((ref) => doc.context.lookup(ref) as PDFStream) : [contents]
  const page = streams.map((stream) => Buffer.from(unpacked(stream)).toString('latin1')).join('\n')

  const text = /\/Inter-(\w+)-\d+ ([\d.]+) Tf\n\S+ TL\n1 0 0 1 (\S+) (\S+) Tm\n<([\dA-F]*)> Tj/g
  const picture = /1 0 0 1 (\S+) (\S+) cm\n1 0 0 1 0 0 cm\n(\S+) 0 0 (\S+) 0 0 cm\n1 0 0 1 0 0 cm\n\/\S+ Do/g
  return {
    texts: [...page.matchAll(text)].map(([, name, ...found]) => {
      const [size, x, y] = found.map(Number) as [number, number, number]
      const cut = fonts.get(name!)!
      const advance = (found[3]!.match(/.{4}/g) ?? []).map((id) => cut.getGlyph(parseInt(id, 16)).advanceWidth)
      const width = (advance.reduce((sum, one) => sum + one, 0) * size) / cut.unitsPerEm
      const what = `text at ${Math.round(x)}, ${Math.round(y)}`
      return { what, left: x, right: x + width, bottom: y - 0.2 * size, top: y + 0.74 * size }
    }),
    pictures: [...page.matchAll(picture)].map(([, ...found]) => {
      const [x, y, width, height] = found.map(Number) as [number, number, number, number]
      const what = `picture at ${Math.round(x)}, ${Math.round(y)}`
      return { what, left: x, right: x + width, bottom: y, top: y + height }
    }),
  }
}

/** The pairs that touch each other */
export const touching = (boxes: Box[]): string[] =>
  boxes.flatMap((a, i) =>
    boxes
      .slice(i + 1)
      .filter((b) => a.left < b.right && b.left < a.right && a.bottom < b.top && b.bottom < a.top)
      .map((b) => `${a.what} and ${b.what}`),
  )

/** The pixels of the picture that is this wide */
export async function pixelsOf(bytes: Uint8Array, wide: number): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes)
  const found = doc.context.enumerateIndirectObjects().flatMap(([, object]) => {
    const width = object instanceof PDFRawStream ? object.dict.get(PDFName.of('Width')) : undefined
    const colours = object instanceof PDFRawStream && String(object.dict.get(PDFName.of('ColorSpace'))) === '/DeviceRGB'
    return width instanceof PDFNumber && width.asNumber() === wide && colours ? [unpacked(object as PDFRawStream)] : []
  })
  return found[0]!
}
