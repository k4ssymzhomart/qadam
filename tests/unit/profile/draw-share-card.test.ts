import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawShareCard, type ShareCardWords, type ShareFormat } from '@/components/profile/draw-share-card'

// The picture itself (P7-S14, docs/02 §5.7.11). jsdom has no canvas, so this one writes down what is drawn where; what it
// looks like was looked at in Chromium and WebKit.
const WIDTH = 342
const PAD = 24
type Letter = { text: string; x: number; y: number; width: number; size: number }
let letters: Letter[] = []
let made: { width: number; height: number; type?: string }[] = []
let blob: Blob | null = new Blob(['png'], { type: 'image/png' })
let context: 'canvas' | null = 'canvas'
const load = vi.fn<(font: string, text: string) => Promise<unknown>>()

function pen(): Partial<CanvasRenderingContext2D> {
  let font = ''
  const size = () => Number(/(\d+(?:\.\d+)?)px/.exec(font)![1])
  const nothing = () => {}
  return {
    get font() {
      return font
    },
    set font(value: string) {
      font = value
    },
    measureText: (text: string) => ({ width: text.length * size() * 0.6 }) as TextMetrics,
    fillText: (text: string, x: number, y: number) => {
      letters.push({ text, x, y, width: size() * 0.6, size: size() })
    },
    createLinearGradient: () => ({ addColorStop: nothing }) as unknown as CanvasGradient,
    ...{ save: nothing, restore: nothing, scale: nothing, translate: nothing },
    ...{ beginPath: nothing, arc: nothing, fill: nothing, fillRect: nothing },
  }
}

/** What stands on the card, line by line from the top */
const lines = () => {
  const byLine = new Map<number, string>()
  for (const { text, y } of letters) byLine.set(y, (byLine.get(y) ?? '') + text)
  return [...byLine].sort(([a], [b]) => a - b).map(([, text]) => text)
}

const card: ShareCardWords = {
  name: 'Аружан',
  school: null,
  term: 'Осень 2026',
  headline: '24 часа волонтёрства.',
  numbers: [
    { label: 'Часы', value: '24' },
    { label: 'Акции', value: '9' },
    { label: 'Работы', value: '3' },
    { label: 'Грамоты', value: '2' },
  ],
}
const longest: ShareCardWords = {
  name: 'Константин-Александр Мұхаммед',
  school: 'Назарбаев Интеллектуальная школа физико-математического направления города Астаны с очень длинным названием',
  term: 'Осень 2026',
  headline: 'Волонтерліктегі алғашқы қадамдарым.',
  numbers: [
    { label: 'Сағат', value: '1 240,5' },
    { label: 'Акциялар', value: '312' },
    { label: 'Жұмыстар', value: '48' },
    { label: 'Мадақтамалар', value: '107' },
  ],
}

beforeEach(() => {
  letters = []
  made = []
  blob = new Blob(['png'], { type: 'image/png' })
  context = 'canvas'
  load.mockReset().mockResolvedValue([])
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load } })
  document.documentElement.style.setProperty('--font-inter', "'Inter', 'Inter Fallback'")
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context && pen()) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done, type) {
    made.push({ width: this.width, height: this.height, type })
    done(blob)
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(document, 'fonts')
})

describe('the picture of the share card', () => {
  it.each([
    ['story', 1080, 1920],
    ['post', 1080, 1080],
  ] as const)('%s is a PNG of %s × %s', async (format, width, height) => {
    expect(await drawShareCard(card, format)).toBe(blob)
    expect(made).toEqual([{ width, height, type: 'image/png' }])
  })

  it('shows the logo, the name, the term, the headline and the four numbers, and no school unasked', async () => {
    await drawShareCard(card, 'story')
    const numbers = [card.numbers.map((one) => one.value).join(''), card.numbers.map((one) => one.label).join('')]
    expect(lines().join('|')).toBe(['Qadam', 'Аружан', 'Осень 2026', '24 часа', 'волонтёрства.', ...numbers].join('|'))
  })

  it('names the school when asked', async () => {
    await drawShareCard({ ...card, school: 'Школа BINOM' }, 'post')
    expect(lines().slice(1, 4)).toEqual(['Аружан', 'Школа BINOM', 'Осень 2026'])
  })

  it.each<[ShareFormat, number, number]>([
    ['story', 250, 1670], // the apps lay their own controls over the rest of a story
    ['post', 76, 1004],
  ])('%s: even the longest words stay on the card, between %s and %s px', async (format, top, bottom) => {
    for (const words of [card, longest, { ...longest, name: '', school: null }]) {
      letters = []
      await drawShareCard(words, format)
      const scale = 1080 / WIDTH
      for (const { text, x, y, width, size } of letters) {
        expect(x, `${text} left`).toBeGreaterThanOrEqual(PAD - 0.01)
        expect(x + width, `${text} right`).toBeLessThanOrEqual(WIDTH - PAD + 0.01)
        expect((y - size) * scale, `${text} top`).toBeGreaterThanOrEqual(top - 5)
        expect(y * scale, `${text} bottom`).toBeLessThanOrEqual(bottom)
      }
    }
  })

  it('cuts a very long school after two lines', async () => {
    await drawShareCard(longest, 'story')
    const all = lines()
    const school = all.slice(all.indexOf('Мұхаммед') + 1, all.indexOf('Осень 2026'))
    expect(school).toHaveLength(2)
    expect(school[1]).toMatch(/[^…]…$/)
  })

  it('leaves no number on another one', async () => {
    await drawShareCard(longest, 'post')
    const row = letters.filter((one) => one.y === letters.at(-1)!.y).sort((a, b) => a.x - b.x)
    for (const [i, one] of row.entries())
      if (i > 0) expect(one.x).toBeGreaterThanOrEqual(row[i - 1]!.x + row[i - 1]!.width * 0.95)
  })

  it('keeps two numbers so far apart that «25,5» and «5» do not read as one', async () => {
    const values = ['25,5', '5', '0', '5']
    await drawShareCard({ ...card, numbers: card.numbers.map((one, i) => ({ ...one, value: values[i]! })) }, 'post')
    const row = letters.filter((one) => one.y === letters.find((two) => two.text === ',')!.y).sort((a, b) => a.x - b.x)
    const [hours, actions] = [row[3]!, row[4]!]
    expect([hours.text, actions.text]).toEqual(['5', '5'])
    expect(actions.x - (hours.x + hours.width)).toBeGreaterThanOrEqual(hours.size / 2)
  })
})

describe('the font of the card', () => {
  it('is there before the first letter is drawn, also for the letters of this card', async () => {
    let arrived = () => {}
    load.mockReturnValue(new Promise<void>((resolve) => (arrived = resolve)))
    const drawing = drawShareCard({ ...card, name: 'Әйгерім' }, 'story')
    await Promise.resolve()
    expect(letters).toEqual([])
    expect(load.mock.calls.map(([font]) => font.split(' ')[0])).toEqual(['600', '700'])
    for (const [font, text] of load.mock.calls) {
      expect(font).toContain("'Inter'")
      expect(text).toContain('Әйгерім')
      expect(text).toContain('Грамоты')
    }
    arrived()
    await drawing
    expect(lines()).toContain('Әйгерім')
  })

  it('does not hold the card for ever when it never comes, and not at all when it fails', async () => {
    vi.useFakeTimers()
    load.mockReturnValue(new Promise(() => {}))
    const drawing = drawShareCard(card, 'story')
    await vi.advanceTimersByTimeAsync(3900)
    expect(letters).toEqual([])
    await vi.advanceTimersByTimeAsync(200)
    expect(await drawing).toBe(blob)
    load.mockRejectedValue(new Error('offline'))
    expect(await drawShareCard(card, 'story')).toBe(blob)
  })
})

describe('a browser that cannot draw', () => {
  it('says so instead of handing out an empty file', async () => {
    context = null
    await expect(drawShareCard(card, 'story')).rejects.toThrow('no canvas')
    context = 'canvas'
    blob = null
    await expect(drawShareCard(card, 'post')).rejects.toThrow('no picture')
  })
})
