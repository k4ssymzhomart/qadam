// Words in fixed places of a page (P7 §5.8): the size at which they fit, where their lines end, and what is left out when
// there is no room. Only the font is asked, so the tests need no page.
import 'server-only'
import { PDFString, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'
import { wrap, writable } from './fonts'

/** `#5B52FF` as pdf-lib takes it */
export const paint = (hex: string): RGB => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  return rgb(r!, g!, b!)
}

/**
 * The largest size from `max` down to `min`, in steps of half a point, at which the text is one line of at most `width`
 * points. `min` when it is wider even then: whoever draws it has to wrap it.
 */
export function fitSize(text: string, font: PDFFont, max: number, min: number, width: number): number {
  const atOne = font.widthOfTextAtSize(writable(text, font), 1)
  const fits = Math.floor((width / atOne) * 2) / 2
  return Math.max(min, Math.min(max, fits))
}

/** What may end a line that is cut: no comma, no opened quotation mark */
const LOOSE_END = /[^\p{L}\p{N}»”")%!?]+$/u

/** `wrap` with an end: of more than `maxLines` lines the rest is left out, and the last one ends in «…». */
export function wrapLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
  maxLines = Number.POSITIVE_INFINITY,
): string[] {
  const lines = wrap(text, font, size, maxWidth)
  if (lines.length <= maxLines) return lines
  let last = lines[maxLines - 1]!.replace(LOOSE_END, '')
  while (last && font.widthOfTextAtSize(`${last}…`, size) > maxWidth) last = last.slice(0, -1).replace(LOOSE_END, '')
  return [...lines.slice(0, maxLines - 1), `${last}…`]
}

/** At most `maxLines` lines at the largest size, in steps of half a point, that keeps every word. Cut only at `min`. */
export function fitLines(
  text: string,
  font: PDFFont,
  max: number,
  min: number,
  width: number,
  maxLines: number,
): { size: number; lines: string[] } {
  let size = max
  while (size > min && wrap(text, font, size, width).length > maxLines) size = Math.max(min, size - 0.5)
  return { size, lines: wrapLines(text, font, size, width, maxLines) }
}

/** The same lines, broken so that they are about equally long: under centred text a last line of one word looks like a slip. */
export function balance(lines: string[], font: PDFFont, size: number, maxWidth: number): string[] {
  const text = lines.join(' ')
  let best = lines
  let [low, high] = [maxWidth / 2, maxWidth]
  for (let step = 0; step < 6 && lines.length > 1; step++) {
    const width = (low + high) / 2
    const narrower = wrap(text, font, size, width)
    // Not one line more, and no word that is cut because the line has become shorter
    if (narrower.length === lines.length && narrower.join(' ') === text) [best, high] = [narrower, width]
    else low = width
  }
  return best
}

/** A tap on this part of the page opens the address. */
export function linkTo(page: PDFPage, url: string, x: number, y: number, width: number, height: number): void {
  const { context } = page.doc
  const action = { Type: 'Action', S: 'URI', URI: PDFString.of(url) }
  const Rect = [x, y, x + width, y + height]
  page.node.addAnnot(
    context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0], Rect, A: action })),
  )
}
