// A certificate, one A4 page across (P7 §5.8) [F4.1, F4.2]. It gets finished words and pictures and only places them: what
// may stand on it was decided before (./certificate-words.ts), and there is no field here for a mark (R6).
import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { PDFDocument, type PDFFont, type RGB } from 'pdf-lib'
import { brand } from '@/config/brand'
import { color } from '@/config/tokens'
import type { Locale } from '@/i18n/locales'
import { renderQrPng } from '@/lib/qr'
import { embedPdfFonts, PdfFontsMissing, readPdfFonts, writable } from './fonts'
import { balance, fitLines, fitSize, linkTo, paint, wrapLines } from './layout'
import { embedSeal } from './seals'

export type CertificatePdfInput = {
  /** The language of the words below, for the program that reads them out */
  lang: Locale
  /** `QDM-XXXX-XXXX` */
  code: string
  /** The public page of this code: what the QR opens */
  verifyUrl: string
  /** The school that has issued it */
  school: string
  /** «Сертификат волонтёра» */
  kind: string
  /** «Награждается» */
  lead: string
  /** The legal name */
  recipientName: string
  /** «1 место», only on the award for a place in a hackathon */
  place: string | null
  /** «за 2 часа волонтёрской работы в акции «Сбор макулатуры»» */
  body: string
  /** «Дата выдачи: 27 декабря 2026 г.» */
  date: string
  /** «Подтверждено: Школа BINOM» */
  confirmedBy: string
  /** Who has confirmed it and as what; an empty line is left out */
  signatory: { name: string; title: string }
  /** «Проверить подлинность: qadam.example/verify/QDM-7F3K-9X2M» */
  verify: string
  /** PNG or JPEG files, the seal of the school first; one that cannot be read, or is far too heavy, is left out */
  seals: Uint8Array[]
}

const PAGE = { width: 841.89, height: 595.28 }
const MARGIN = 48
const CENTRE = PAGE.width / 2
const RIGHT = PAGE.width - MARGIN
/** The lower part has two floors: the words stand beside the upper half of the QR, the seals between them and the margin. */
const QR = 104
const SEAL = { height: 56, width: 90, gap: 16, most: 4 }
const WORDS = 142
/** Vercel sends 4.5 MB at most. With seals as they should be a certificate has less than 300 KB. */
const MOST_BYTES = 4_000_000
const LOGO = path.join(process.cwd(), 'assets/pdf/qadam-logo.png')

const INK = paint(color.ink)
const MUTED = paint(color.muted)
const LANGUAGE: Record<Locale, string> = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en' }

type Style = { font: PDFFont; size: number; color: RGB }

/** The logo belongs to the files without which there is no document, like the fonts. */
const readLogo = () =>
  readFile(LOGO).catch((error: NodeJS.ErrnoException) => {
    throw new PdfFontsMissing(error.code)
  })

export async function renderCertificatePdf(input: CertificatePdfInput): Promise<Uint8Array> {
  const [fonts, logo, qr] = await Promise.all([readPdfFonts(), readLogo(), renderQrPng(input.verifyUrl, 440, 1)])
  const doc = await PDFDocument.create()
  const { regular, semibold, bold } = await embedPdfFonts(doc, fonts)
  // What the program of the reader shows about the file: the code, never whose it is.
  doc.setTitle(`${brand.name} ${input.code}`)
  doc.setLanguage(LANGUAGE[input.lang])
  doc.setCreator(brand.name)
  doc.setProducer(brand.name)

  const page = doc.addPage([PAGE.width, PAGE.height])
  /** Lines one under the other; `x` is where they begin (0), their middle (0.5) or their end (1). Returns the last baseline. */
  const write = (
    lines: string[],
    { font, size, color }: Style,
    x: number,
    align: 0 | 0.5 | 1,
    y: number,
    leading = 0,
  ) => {
    lines.forEach((line, i) => {
      const at = x - font.widthOfTextAtSize(line, size) * align
      page.drawText(line, { x: at, y: y - i * leading, font, size, color })
    })
    return y - Math.max(0, lines.length - 1) * leading
  }

  page.drawRectangle({ x: 0, y: PAGE.height - 10, width: PAGE.width, height: 10, color: paint(color.violet) })
  const mark = await doc.embedPng(logo)
  page.drawImage(mark, { x: MARGIN, y: 521, width: (26 * mark.width) / mark.height, height: 26 })
  const school = wrapLines(input.school, regular, 11, 420, 3)
  write(school, { font: regular, size: 11, color: MUTED }, RIGHT, 1, 530 + (school.length - 1) * 7, 14)

  // From the title down everything hangs on the line above it, so that a long name or title pushes and never overlaps.
  const kind = fitSize(input.kind, bold, 32, 18, RIGHT - MARGIN)
  write([writable(input.kind, bold)], { font: bold, size: kind, color: INK }, CENTRE, 0.5, 430)
  write([writable(input.lead, regular)], { font: regular, size: 12, color: MUTED }, CENTRE, 0.5, 398)
  // A legal name is never cut: what is too long for one line gets two.
  const nameSize = fitSize(input.recipientName, semibold, 28, 18, 640)
  const name = fitLines(input.recipientName, semibold, nameSize, 9, 640, nameSize > 18 ? 1 : 2)
  const nameLines = balance(name.lines, semibold, name.size, 640)
  let y = write(
    nameLines,
    { font: semibold, size: name.size, color: INK },
    CENTRE,
    0.5,
    nameLines.length > 1 ? 366 : 358,
    22,
  )
  if (input.place) {
    const place = { font: semibold, size: 16, color: paint(color.violetPress) }
    y = write([writable(input.place, semibold)], place, CENTRE, 0.5, y - 32)
  }
  const body = fitLines(input.body, regular, 14, 12, 600, 4)
  const bodyLines = balance(body.lines, regular, body.size, 600)
  y = write(bodyLines, { font: regular, size: body.size, color: INK }, CENTRE, 0.5, y - (input.place ? 30 : 36), 19)
  const date = { font: regular, size: 11, color: MUTED }
  write([writable(input.date, regular)], date, CENTRE, 0.5, Math.min(226, y - 24))

  // Who confirms it: whole names, smaller if need be. The column grows upwards, because the seals stand below it, and a long
  // name of a school runs above both columns.
  const LEFT = 340
  const LEADING = 13
  const wide = fitSize(input.confirmedBy, semibold, 11, 8, LEFT) < 11
  const column = [
    { ...fitLines(input.confirmedBy, semibold, 11, 8, wide ? 640 : LEFT, 2), font: semibold, color: INK, before: 0 },
    { ...fitLines(input.signatory.name, regular, 11, 8, LEFT, 2), font: regular, color: INK, before: 16 },
    { ...fitLines(input.signatory.title, regular, 10, 8, LEFT, 2), font: regular, color: MUTED, before: 14 },
  ].filter(({ lines }) => lines.length > 0)
  const heights = column.map(({ before, lines }, i) => (i && before) + (lines.length - 1) * LEADING)
  let left = Math.max(WORDS + (wide ? 16 + heights[0]! : 0), 112 + heights.reduce((sum, height) => sum + height, 0))
  column.forEach(({ lines, before, ...style }, i) => {
    left = write(lines, style, MARGIN, 0, left - (i && before), LEADING)
  })

  // How to check it: the code and the address beside the QR that opens it
  const ADDRESS = 256
  const qrX = RIGHT - QR
  page.drawImage(await doc.embedPng(qr), { x: qrX, y: MARGIN, width: QR, height: QR })
  linkTo(page, input.verifyUrl, qrX, MARGIN, QR, QR)
  write([input.code], { font: semibold, size: 12, color: INK }, qrX - 12, 1, WORDS)
  const { lines, size } = fitLines(input.verify, regular, 9, 7, ADDRESS, 3)
  write(lines, { font: regular, size, color: MUTED }, qrX - 12, 1, WORDS - 14, lines.length > 2 ? 10 : 12)
  linkTo(page, input.verifyUrl, qrX - 12 - ADDRESS, WORDS - 38, ADDRESS, 34)

  const seals = (await Promise.all(input.seals.slice(0, SEAL.most).map((file) => embedSeal(doc, file))))
    .flatMap((image) => image ?? [])
    .map((image) => ({ image, ...image.scaleToFit(SEAL.width, SEAL.height) }))
  let x = CENTRE - (seals.reduce((sum, { width }) => sum + width, 0) + SEAL.gap * (seals.length - 1)) / 2
  for (const { image, width, height } of seals) {
    page.drawImage(image, { x, y: MARGIN + (SEAL.height - height) / 2, width, height })
    x += width + SEAL.gap
  }
  const bytes = await doc.save()
  if (bytes.length <= MOST_BYTES || input.seals.length === 0) return bytes
  console.error({ scope: 'certificates.seals', code: 'too_heavy' })
  return renderCertificatePdf({ ...input, seals: input.seals.slice(0, -1) })
}
