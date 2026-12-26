// The letters of our PDF files (docs/03 §14.4). scripts/make-pdf-fonts.mjs prepares the three cuts of Inter; `next.config.ts`
// ships them with the routes that draw. They are read once per instance of the function and embedded whole: a subset made by
// pdf-lib itself loses letters of some fonts.
import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import type { PDFDocument, PDFFont } from 'pdf-lib'

const DIR = path.join(process.cwd(), 'assets/fonts')
const cut = (name: string) => readFile(path.join(DIR, `Inter-${name}.pdf.ttf`))

export type FontFiles = { regular: Uint8Array; semibold: Uint8Array; bold: Uint8Array }
export type PdfFonts = Record<keyof FontFiles, PDFFont>

/** The files are not there, or not readable: no PDF can be drawn, and that is not the reader's fault. */
export class PdfFontsMissing extends Error {}

let files: Promise<FontFiles> | undefined
/** Ask before anything that leaves a trace, e.g. an entry in the audit log: without the fonts there will be no file. */
export function readPdfFonts(): Promise<FontFiles> {
  files ??= Promise.all([cut('Regular'), cut('SemiBold'), cut('Bold')]).then(
    ([regular, semibold, bold]) => ({ regular, semibold, bold }),
    (error: NodeJS.ErrnoException) => {
      files = undefined // the next request looks again
      throw new PdfFontsMissing(error.code)
    },
  )
  return files
}

/**
 * Off, all of them: pdf-lib measures and writes one glyph per letter. A ligature or another form of a letter would have no
 * width in the file, and the next letters would run into it.
 */
const features = Object.fromEntries(
  ['ccmp', 'locl', 'rlig', 'mark', 'mkmk', 'calt', 'clig', 'liga', 'rclt', 'curs', 'kern'].map((tag) => [tag, false]),
)

export async function embedPdfFonts(doc: PDFDocument, bytes: FontFiles): Promise<PdfFonts> {
  doc.registerFontkit(fontkit)
  const embed = (font: Uint8Array) => doc.embedFont(font, { subset: false, features })
  const [regular, semibold, bold] = await Promise.all([embed(bytes.regular), embed(bytes.semibold), embed(bytes.bold)])
  return { regular, semibold, bold }
}

/** Soft hyphens, joiners, marks of direction: a font draws some of them */
const INVISIBLE = /\p{Cf}/u
const sets = new WeakMap<PDFFont, Set<number>>()
function lettersOf(font: PDFFont): Set<number> {
  const known = sets.get(font) ?? new Set(font.getCharacterSet())
  sets.set(font, known)
  return known
}

/**
 * The text as this font can write it. Letters it lacks fall back to a plainer form (₂ → 2); what has none, e.g. an emoji in
 * a title, is left out.
 */
export function writable(text: string, font: PDFFont): string {
  const known = lettersOf(font)
  const has = (char: string) => known.has(char.codePointAt(0)!)
  return [...text.normalize('NFC').replace(/[\u0000-\u001F\u2028\u2029]+/g, ' ')]
    .map((char) => (INVISIBLE.test(char) ? '' : has(char) ? char : [...char.normalize('NFKC')].filter(has).join('')))
    .join('')
    .replace(/ {2,}/g, ' ')
    .trim()
}

/** Lines of at most `width` points. A word that is wider than a line is cut, so nothing runs off the page. */
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const fits = (line: string) => font.widthOfTextAtSize(line, size) <= width
  const lines: string[] = []
  let line = ''
  for (const word of writable(text, font).split(' ')) {
    const longer = line ? `${line} ${word}` : word
    if (fits(longer)) {
      line = longer
      continue
    }
    if (line) lines.push(line)
    let rest = [...word]
    while (rest.length > 1 && !fits(rest.join(''))) {
      let n = rest.length - 1
      while (n > 1 && !fits(rest.slice(0, n).join(''))) n--
      lines.push(rest.slice(0, n).join(''))
      rest = rest.slice(n)
    }
    line = rest.join('')
  }
  return line ? [...lines, line] : lines
}
