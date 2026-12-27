// The share card as a picture (P7-S14, docs/02 §5.7.11), drawn by hand with the tokens and the font of the app. Every length
// is a px of the design, a card 342 wide; the canvas enlarges it to 1080.
import { brand } from '@/config/brand'
import { color } from '@/config/tokens'

export type ShareFormat = 'story' | 'post'
export type ShareCardWords = {
  /** The first name and nothing else of the name [N9] */
  name: string
  /** Only when the student has asked for it */
  school: string | null
  /** «Осень 2026» */
  term: string
  /** «24 часа волонтёрства.» */
  headline: string
  numbers: { label: string; value: string }[]
}

export const PIXELS = { story: { width: 1080, height: 1920 }, post: { width: 1080, height: 1080 } } as const
const WIDTH = 342
const PAD = 24
const INNER = WIDTH - 2 * PAD
/** Above and below. Apps lay their own controls over the first and last 250 px of a story. */
const EDGE = { story: 79, post: PAD } as const
const FONT_PATIENCE_MS = 4000

type Style = { size: number; line: number; weight: 600 | 700; tracking: number }
/** `text-*` of docs/02 §2.5; `word` is the wordmark of `Logo size="sm"` */
const TEXT = {
  word: { size: 14, line: 20, weight: 600, tracking: -0.02 },
  name: { size: 22, line: 28, weight: 600, tracking: -0.02 },
  small: { size: 13, line: 18, weight: 600, tracking: -0.003 },
  headline: { size: 40, line: 44, weight: 700, tracking: -0.03 },
  number: { size: 48, line: 52, weight: 700, tracking: -0.03 },
} as const satisfies Record<string, Style>
const scaled = (style: Style, by: number): Style => ({ ...style, size: style.size * by, line: style.line * by })
const sum = (all: number[]) => all.reduce((a, b) => a + b, 0)

type Pen = { ctx: CanvasRenderingContext2D; family: string }

function widthOf({ ctx, family }: Pen, text: string, { weight, size, tracking }: Style): number {
  ctx.font = `${weight} ${size}px ${family}`
  return ctx.measureText(text).width + (Array.from(text).length - 1) * tracking * size
}

/**
 * Letter by letter, because Safari knows no `letterSpacing` on a canvas. Each one is measured together with those before
 * it, so the kerning stays. `top` is that of the line box, as in CSS.
 */
function write({ ctx, family }: Pen, text: string, { weight, size, line, tracking }: Style, x: number, top: number) {
  ctx.font = `${weight} ${size}px ${family}`
  const baseline = top + line / 2 + size * 0.364 // half of what Inter rises above the line more than it falls below it
  Array.from(text).forEach((letter, i, all) => {
    const upTo = ctx.measureText(all.slice(0, i + 1).join('')).width
    ctx.fillText(letter, x + upTo - ctx.measureText(letter).width + i * tracking * size, baseline)
  })
}

function wrap(pen: Pen, text: string, style: Style): string[] {
  const lines: string[] = []
  for (const word of text.split(/\s+/)) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word
    if (lines.length > 0 && widthOf(pen, longer, style) <= INNER) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

/** Small enough for its longest word */
function fitted(pen: Pen, text: string, style: Style): Style {
  const widest = Math.max(...text.split(/\s+/).map((word) => widthOf(pen, word, style)))
  return widest > INNER ? scaled(style, INNER / widest) : style
}

type Line = { text: string; style: Style; above: number }

/** Everything below the pattern, at `by` of its size */
function compose(pen: Pen, words: ShareCardWords, by: number) {
  const lines: Line[] = []
  const add = (text: string, look: Style, above: number, most = Infinity) => {
    const style = fitted(pen, text, scaled(look, by))
    const all = wrap(pen, text, style)
    const kept = all.slice(0, most)
    if (kept.length < all.length) {
      const last = kept.pop()!.split(' ')
      while (last.length > 1 && widthOf(pen, `${last.join(' ')}…`, style) > INNER) last.pop()
      kept.push(`${last.join(' ')}…`)
    }
    kept.forEach((line, i) => lines.push({ text: line, style, above: i === 0 ? above * by : 0 }))
  }
  if (words.name) add(words.name, TEXT.name, 0)
  if (words.school) add(words.school, TEXT.small, 2, 2)
  add(words.term, TEXT.small, 2)
  add(words.headline, TEXT.headline, 10)
  const row = rowOf(pen, words.numbers, by)
  const above = 20 * by
  const height = sum(lines.map((line) => line.above + line.style.line)) + above + row.number.line + row.label.line
  return { lines, row: { ...row, above }, height }
}

/** The numbers side by side, spread over the card; large ones and long words make all of them smaller. */
function rowOf(pen: Pen, numbers: ShareCardWords['numbers'], by: number) {
  for (let size = by; ; size -= 0.05) {
    const number = scaled(TEXT.number, size)
    const label = scaled(TEXT.small, Math.max(size, 0.8 * by))
    const values = numbers.map((one) => widthOf(pen, one.value, number))
    const widths = numbers.map((one, i) => Math.max(values[i]!, widthOf(pen, one.label, label)))
    const gap = (INNER - sum(widths)) / Math.max(1, numbers.length - 1)
    // Closer than half their size «25,5» and «5» would read as one number
    const apart = Math.min(...widths.slice(0, -1).map((width, i) => width + gap - values[i]!))
    if ((gap >= 12 && apart >= number.size / 2) || size <= 0.4) return { number, label, widths, gap }
  }
}

/** From brand/logo/qadam-mark.svg, viewBox 22 × 17.2: three steps with round ends (docs/02 §3.3) */
const STEPS = [
  [0, 12.6, 13],
  [6.5, 6.3, 10.5],
  [13, 0, 9],
] as const
function mark(ctx: CanvasRenderingContext2D, x: number, y: number, scaleX: number, scaleY: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scaleX, scaleY)
  for (const [left, top, width] of STEPS) {
    ctx.beginPath() // no `roundRect`: iPhones have it only from iOS 16 on
    ctx.arc(left + 2.3, top + 2.3, 2.3, Math.PI / 2, Math.PI * 1.5)
    ctx.arc(left + width - 2.3, top + 2.3, 2.3, -Math.PI / 2, Math.PI / 2)
    ctx.fill()
  }
  ctx.restore()
}

/** `reps-md`: the tile of public/brand/qadam-reps-tile.svg, 360 × 118, at 0.7 */
function reps(ctx: CanvasRenderingContext2D, height: number) {
  ctx.save()
  ctx.scale(0.7, 0.7)
  for (let y = 0; y * 0.7 < height; y += 118) {
    for (let x = -180; x * 0.7 < WIDTH + 126; x += 180) {
      mark(ctx, x + 10, y - 53, -4, 4)
      mark(ctx, x + 12, y + 6, 4, 4)
    }
  }
  ctx.restore()
}

function paint(pen: Pen, words: ShareCardWords, format: ShareFormat) {
  const { ctx } = pen
  const height = (PIXELS[format].height / PIXELS[format].width) * WIDTH
  const edge = EDGE[format]
  const room = height - 2 * edge - TEXT.word.line - PAD
  let block = compose(pen, words, 1)
  for (let by = 0.95; block.height > room && by > 0.5; by -= 0.05) block = compose(pen, words, by)

  ctx.fillStyle = color.violet
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.fillStyle = color.violetTint
  reps(ctx, height)
  // `reps-quiet-bottom`, but the pattern has always gone where the words begin
  let y = height - edge - block.height
  const quiet = Math.min(y - 8, height * 0.65)
  const veil = ctx.createLinearGradient(0, quiet - height * 0.25, 0, quiet)
  veil.addColorStop(0, `${color.violet}00`)
  veil.addColorStop(1, color.violet)
  ctx.fillStyle = veil
  ctx.fillRect(0, 0, WIDTH, height)

  ctx.fillStyle = color.white
  mark(ctx, PAD, edge + 3.5, 13 / 17.2, 13 / 17.2)
  write(pen, brand.name, TEXT.word, PAD + (13 / 17.2) * 22 + 6, edge)
  for (const { text, style, above } of block.lines) {
    write(pen, text, style, PAD, y + above)
    y += above + style.line
  }
  const { number, label, widths, gap, above } = block.row
  let x = PAD
  words.numbers.forEach((one, i) => {
    write(pen, one.value, number, x, y + above)
    write(pen, one.label, label, x, y + above + number.line)
    x += widths[i]! + gap
  })
}

/** A PNG, or an error when the browser gives no canvas (a phone without memory). */
export async function drawShareCard(words: ShareCardWords, format: ShareFormat): Promise<Blob> {
  const inter = getComputedStyle(document.documentElement).getPropertyValue('--font-inter').trim()
  const family = [inter, 'system-ui', 'sans-serif'].filter(Boolean).join(', ')
  // With the letters of the card: Kazakh ones lie in a file of their own, which the page may not have needed so far.
  const { name, school, term, headline, numbers } = words
  const letters = [brand.name, name, school, term, headline, ...numbers.flatMap((one) => [one.label, one.value])].join(
    '',
  )
  await Promise.race([
    Promise.all([600, 700].map((weight) => document.fonts.load(`${weight} 40px ${family}`, letters))),
    new Promise((resolve) => setTimeout(resolve, FONT_PATIENCE_MS)),
  ]).catch(() => undefined) // without it the font of the system draws

  const canvas = document.createElement('canvas')
  Object.assign(canvas, PIXELS[format])
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('share card: no canvas')
  ctx.scale(canvas.width / WIDTH, canvas.width / WIDTH)
  paint({ ctx, family }, words, format)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  canvas.width = canvas.height = 0 // Safari keeps the memory otherwise
  if (!blob) throw new Error('share card: no picture')
  return blob
}
