// A portfolio on A4 (P5 §5.8). It gets finished words and only places them: what may stand in the file was decided before
// (`src/features/export/model.ts`), and there is no field here for a mark or a contact.
import 'server-only'
import { degrees, PDFDocument, PDFString, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'
import { brand } from '@/config/brand'
import { color } from '@/config/tokens'
import type { PortfolioDocument } from '@/features/export/types'
import { embedPdfFonts, readPdfFonts, wrap, writable, type PdfFonts } from './fonts'

/** A4 upright, in points */
const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 48
const WIDTH = PAGE.width - 2 * MARGIN
/** Nothing of the text goes below; the footer stands there */
const BOTTOM = MARGIN + 16
const FOOTER_Y = 30

const paint = (hex: string): RGB => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  return rgb(r!, g!, b!)
}
const INK = paint(color.ink)
const MUTED = paint(color.muted)
const VIOLET = paint(color.violet)
const LINE = paint(color.line)

type Style = { font: PDFFont; size: number; leading: number; color: RGB }
/** One line of a block: `down` is its baseline, counted from the top of the block */
type Line = Style & { text: string; x: number; down: number; url?: string }
/** Never torn apart by the end of a page */
type Block = { height: number; lines: Line[] }

const stylesOf = ({ regular, semibold, bold }: PdfFonts) => ({
  brand: { font: bold, size: 13, leading: 18, color: VIOLET },
  overline: { font: semibold, size: 11, leading: 16, color: MUTED },
  name: { font: bold, size: 24, leading: 30, color: INK },
  heading: { font: semibold, size: 14, leading: 20, color: INK },
  strong: { font: semibold, size: 10.5, leading: 15, color: INK },
  text: { font: regular, size: 10.5, leading: 15, color: INK },
  quiet: { font: regular, size: 9.5, leading: 14, color: MUTED },
  link: { font: regular, size: 9.5, leading: 14, color: VIOLET },
  footer: { font: regular, size: 8.5, leading: 12, color: MUTED },
})
type Styles = ReturnType<typeof stylesOf>

/** The baseline that puts capitals in the middle of a line */
const baseline = ({ size, leading }: Style) => leading / 2 + size * 0.36
const widthOf = (text: string, { font, size }: Style) => font.widthOfTextAtSize(text, size)

type Paragraph = { text: string; style: Style; url?: string }
/** Paragraphs one under the other. A paragraph without a letter that can be written reads «—». */
function stack(paragraphs: Paragraph[], { width = WIDTH, before = 0, after = 0 } = {}): Block {
  const lines: Line[] = []
  let height = before
  for (const { text, style, url } of paragraphs) {
    const wrapped = wrap(text, style.font, style.size, width)
    for (const line of wrapped.length > 0 ? wrapped : ['—']) {
      lines.push({ ...style, text: line, x: MARGIN, down: height + baseline(style), url })
      height += style.leading
    }
  }
  return { height: height + after, lines }
}
/** The end of the first line, against the right edge or `inset` points before it */
function atRight(block: Block, text: string, style: Style, inset = 0): void {
  const line = writable(text, style.font)
  const x = PAGE.width - MARGIN - inset - widthOf(line, style)
  block.lines.push({ ...style, text: line, x, down: block.lines[0]!.down })
}

/** A link over the words: the address stands there as text too, for paper. */
function link(page: PDFPage, url: string, x: number, y: number, width: number, { size }: Style) {
  const { context } = page.doc
  const action = { Type: 'Action', S: 'URI', URI: PDFString.of(url) }
  const Rect = [x, y - size * 0.25, x + width, y + size * 0.85]
  page.node.addAnnot(
    context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0], Rect, A: action })),
  )
}

/** Fills one page after the other from the top down. */
function flow(doc: PDFDocument) {
  const start = PAGE.height - MARGIN
  let page = doc.addPage([PAGE.width, PAGE.height])
  let y = start
  const put = ({ height, lines }: Block) => {
    for (const { text, font, size, color, x, down, url, leading } of lines) {
      page.drawText(text, { x, y: y - down, font, size, color })
      if (url)
        link(page, url, x, y - down, widthOf(text, { font, size, leading, color }), { font, size, leading, color })
    }
    y -= height
  }
  /** All of these on one page, on a new one when this one has no room; `ruled`: under a thin line, if something is above */
  return (blocks: Block[], ruled = false) => {
    const height = blocks.reduce((sum, block) => sum + block.height, 0)
    if (y - height < BOTTOM && y < start) {
      page = doc.addPage([PAGE.width, PAGE.height])
      y = start
    }
    if (ruled && y < start) {
      page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE.width - MARGIN, y }, thickness: 0.75, color: LINE })
    }
    blocks.forEach(put)
  }
}

/** Across the middle of the page: on one line, smaller if need be, or on several when the name of a university is long */
function watermark(page: PDFPage, text: string, font: PDFFont) {
  const angle = 35
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
  // Longer lines would leave the page at both ends.
  const width = 600
  const size = [28, 26, 24].find((one) => wrap(text, font, one, width).length === 1) ?? 22
  const leading = size * 1.3
  const lines = wrap(text, font, size, width)
  lines.forEach((line, i) => {
    // From the middle of the page half a line back along the text, and up or down to the place of this line
    const back = font.widthOfTextAtSize(line, size) / 2
    const up = ((lines.length - 1) / 2 - i) * leading - size * 0.36
    page.drawText(line, {
      x: PAGE.width / 2 - back * cos - up * sin,
      y: PAGE.height / 2 - back * sin + up * cos,
      font,
      size,
      color: INK,
      opacity: 0.12,
      rotate: degrees(angle),
    })
  })
}

const joined = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ')

function headBlock({ holder, generatedOn, labels }: PortfolioDocument, s: Styles): Block {
  const top = stack([{ text: brand.name, style: s.brand }], { after: 22 })
  atRight(top, generatedOn, s.quiet)
  const person = stack(
    [
      { text: labels.title, style: s.overline },
      { text: holder.name, style: s.name },
      { text: joined(holder.gradeLine, holder.school), style: { ...s.text, color: MUTED } },
    ],
    { after: 10 },
  )
  return {
    height: top.height + person.height,
    lines: [...top.lines, ...person.lines.map((line) => ({ ...line, down: line.down + top.height }))],
  }
}

const ROW = { before: 8, after: 8 }
/** The last two columns of the hours, from the right edge */
const HOURS = 64
const DATE = 140
function hoursRow({ title, date, hours }: PortfolioDocument['hours']['rows'][number], s: Styles): Block {
  const row = stack([{ text: title, style: s.text }], { ...ROW, width: WIDTH - HOURS - DATE })
  atRight(row, date, s.quiet, HOURS)
  atRight(row, hours, s.strong)
  return row
}
const workRow = (work: PortfolioDocument['works'][number], s: Styles) =>
  stack(
    [
      { text: work.title, style: s.strong },
      { text: joined(work.typeLabel, work.subject, work.reviewedOn, work.defendedLabel), style: s.quiet },
    ],
    ROW,
  )
const certificateRow = (
  { title, kindLabel, date, code, verifyUrl }: PortfolioDocument['certificates'][number],
  labels: PortfolioDocument['labels'],
  s: Styles,
) =>
  stack(
    [
      { text: title, style: s.strong },
      { text: joined(kindLabel, date, code), style: s.quiet },
      { text: labels.verify(verifyUrl), style: s.link, url: verifyUrl },
    ],
    ROW,
  )

export async function renderPortfolioPdf(input: PortfolioDocument): Promise<Uint8Array> {
  const { locale, holder, hours, works, certificates, labels } = input
  const bytes = await readPdfFonts()
  const doc = await PDFDocument.create()
  const fonts = await embedPdfFonts(doc, bytes)
  const s = stylesOf(fonts)

  // What the program of the reader shows about the file: never whose it is.
  doc.setTitle(labels.title)
  doc.setLanguage(locale)
  doc.setCreator(brand.name)
  doc.setProducer(brand.name)

  const place = flow(doc)
  /** The heading never stands alone at the end of a page. */
  const section = (heading: string, rows: Block[], intro?: string) => {
    const head = [stack([{ text: heading, style: s.heading }], { before: 18, after: intro ? 2 : 0 })]
    if (intro) head.push(stack([{ text: intro, style: s.strong }], { after: 4 }))
    const [first, ...rest] = rows.length > 0 ? rows : [stack([{ text: labels.empty, style: s.quiet }], ROW)]
    place([...head, first!])
    for (const row of rest) place([row], true)
  }

  place([headBlock(input, s)])
  section(
    labels.hours,
    hours.rows.map((row) => hoursRow(row, s)),
    joined(hours.yearTotal, hours.lifetimeTotal),
  )
  section(
    labels.works,
    works.map((work) => workRow(work, s)),
  )
  section(
    labels.certificates,
    certificates.map((one) => certificateRow(one, labels, s)),
  )

  const all = doc.getPages()
  all.forEach((page, i) => {
    const draw = (text: string, x: number) =>
      page.drawText(text, { x, y: FOOTER_Y, font: s.footer.font, size: s.footer.size, color: MUTED })
    const n = writable(labels.page(i + 1, all.length), s.footer.font)
    const right = PAGE.width - MARGIN - widthOf(n, s.footer)
    draw(n, right)
    // On paper the pages of several people get mixed up.
    const [whose] = wrap(holder.name, s.footer.font, s.footer.size, right - MARGIN - 16)
    if (whose) draw(whose, MARGIN)
    if (input.watermark) watermark(page, input.watermark, fonts.regular)
  })
  return doc.save()
}
