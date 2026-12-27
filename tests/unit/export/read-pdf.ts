import { existsSync, readFileSync } from 'node:fs'
import fontkit from '@pdf-lib/fontkit'
import {
  decodePDFRawStream,
  PDFArray,
  PDFDocument,
  PDFRawStream,
  type PDFFont,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib'
import { embedPdfFonts, type FontFiles } from '@/lib/pdf/fonts'

// The PDF tests read the finished file as a program does: a page holds glyphs, and where each line of them stands.

const OWN = ['Regular', 'SemiBold', 'Bold'].map((cut) => `assets/fonts/Inter-${cut}.pdf.ttf`)
/** Until our own cuts are in the repo: a font of the system that knows every Kazakh letter. It is only read here. */
const STAND_INS = [
  '/System/Library/Fonts/Supplemental/Arial.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
]
function findFonts(): FontFiles | null {
  const paths = OWN.every((path) => existsSync(path)) ? OWN : STAND_INS.filter((path) => existsSync(path)).slice(0, 1)
  const [regular, semibold = regular, bold = regular] = paths.map((path) => new Uint8Array(readFileSync(path)))
  return regular ? { regular, semibold: semibold!, bold: bold! } : null
}
/** null on a machine without any of them: the tests that draw are skipped there. */
export const testFonts = findFonts()

export const embedded = async (): Promise<PDFFont> =>
  (await embedPdfFonts(await PDFDocument.create(), testFonts!)).regular

type Glyph = { advanceWidth: number }
type Cut = {
  unitsPerEm: number
  getGlyph: (id: number) => Glyph
  layout: (text: string) => { glyphs: { id: number }[] }
}

/** One line of text: its glyphs as four digits each, and where it begins and ends on the page */
type Drawn = { glyphs: string; size: number; from: [x: number, y: number]; to: [x: number, y: number] }

export async function readPdf(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes)
  const cuts = [...new Set(Object.values(testFonts!))].map((font) => fontkit.create(font) as unknown as Cut)

  function drawnOn(page: PDFPage): Drawn[] {
    const contents = page.node.Contents()
    const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => doc.context.lookup(ref)) : [contents]
    const content = streams
      .map((stream) => (stream instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(stream).decode()) : ''))
      .join('\n')
    const line = /([\d.]+) Tf\n\S+ TL\n(\S+) (\S+) \S+ \S+ (\S+) (\S+) Tm\n<([\dA-F]*)> Tj/g
    return [...content.matchAll(line)].map(([, ...found]) => {
      const [size, cos, sin, x, y] = found.slice(0, 5).map(Number) as [number, number, number, number, number]
      const ids = found[5]!.match(/.{4}/g) ?? []
      // The widest of the three cuts: a line that fits like this fits.
      const width = Math.max(
        ...cuts.map((cut) =>
          ids.reduce((sum, id) => sum + (cut.getGlyph(parseInt(id, 16)).advanceWidth * size) / cut.unitsPerEm, 0),
        ),
      )
      return { glyphs: found[5]!, size, from: [x, y], to: [x + cos * width, y + sin * width] }
    })
  }
  const pages = doc.getPages().map(drawnOn)

  /** Is this the text of the line, in whichever cut; `part`: does it stand somewhere in the line */
  function reads(text: string, part = false) {
    const hex = ({ id }: { id: number }) => id.toString(16).toUpperCase().padStart(4, '0')
    const forms = cuts.map((cut) => cut.layout(text).glyphs.map(hex).join(''))
    return ({ glyphs }: Drawn) => forms.some((form) => (part ? glyphs.includes(form) : glyphs === form))
  }

  return {
    doc,
    pages,
    /** The pages, from 0, with such a line */
    pagesWith: (text: string, { part = false } = {}): number[] =>
      pages.flatMap((lines, i) => (lines.some(reads(text, part)) ? [i] : [])),
    /** How many lines read like this */
    count: (text: string): number => pages.flat().filter(reads(text)).length,
    /** What a tap on the page opens */
    links: doc
      .getPages()
      .flatMap((page) => page.node.Annots()?.asArray() ?? [])
      .map((ref) => /\/URI \(([^)]*)\)/.exec(String(doc.context.lookup(ref as PDFRef)))![1]!),
  }
}
