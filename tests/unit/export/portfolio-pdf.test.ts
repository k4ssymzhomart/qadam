// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { PortfolioDocument } from '@/features/export/types'
import { wrap, writable } from '@/lib/pdf/fonts'
import { renderPortfolioPdf } from '@/lib/pdf/portfolio'
import { embedded, readPdf, testFonts } from './read-pdf'

vi.mock('@/lib/pdf/fonts', async (original) => ({
  ...(await original<typeof import('@/lib/pdf/fonts')>()),
  readPdfFonts: async () => testFonts,
}))

const KAZAKH = 'Әлем · Қадам · Ұстаз · Үміт · Іскер'
const WATERMARK = 'Выгружено: Demo University, 27 дек. 2026 г.'
const work: PortfolioDocument['works'][number] = {
  title: 'Качество воды в реке Есиль',
  typeLabel: 'Ресерч',
  subject: 'Химия',
  reviewedOn: 'Проверено 12 декабря 2026 г.',
  defendedLabel: 'Защищено',
}
const input = (over: Partial<PortfolioDocument> = {}): PortfolioDocument => ({
  locale: 'ru',
  holder: { name: 'Сейткали Аружан Ерланқызы', gradeLine: '9 класс', school: 'Школа BINOM' },
  generatedOn: 'Сформировано 27 декабря 2026 г.',
  hours: {
    yearTotal: 'В этом учебном году: 2 ч',
    lifetimeTotal: 'Всего: 12,5 ч',
    rows: [{ title: KAZAKH, date: '14 декабря 2026 г.', hours: '2 ч' }],
  },
  works: [work],
  certificates: [
    {
      code: 'QDM-7F3K-9Q2M',
      kindLabel: 'Волонтёрство',
      title: 'Сбор макулатуры',
      date: '20 декабря 2026 г.',
      verifyUrl: 'https://example.test/verify/QDM-7F3K-9Q2M',
    },
  ],
  labels: {
    title: 'Портфолио',
    hours: 'Волонтёрские часы',
    works: 'Проверенные работы',
    certificates: 'Грамоты',
    verify: (url) => `Проверить: ${url}`,
    page: (n, total) => `Стр. ${n} из ${total}`,
    empty: 'Пока нет записей.',
  },
  ...over,
})
const sixtyHours: PortfolioDocument['hours'] = {
  yearTotal: null,
  lifetimeTotal: 'Всего: 90 ч',
  rows: Array.from({ length: 60 }, (_, i) => ({
    title: `Акция ${i + 1}`,
    date: '14 декабря 2026 г.',
    hours: '1,5 ч',
  })),
}
const render = async (over?: Partial<PortfolioDocument>) => readPdf(await renderPortfolioPdf(input(over)))
/** Lines that begin or end outside of the page */
const offPaper = ({ pages }: Awaited<ReturnType<typeof render>>) =>
  pages.flat().filter(({ from, to }) => [from, to].some(([x, y]) => x < 0 || x > 595.28 || y < 0 || y > 841.89))

describe.skipIf(!testFonts)('renderPortfolioPdf', () => {
  it('is a PDF with the Kazakh and Russian words of the student', async () => {
    const bytes = await renderPortfolioPdf(input())
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe('%PDF-')
    const pdf = await readPdf(bytes)
    expect(pdf.doc.getPageCount()).toBe(1)
    expect(pdf.doc.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 })
    for (const text of [
      KAZAKH,
      'Сейткали Аружан Ерланқызы',
      '9 класс · Школа BINOM',
      'Сформировано 27 декабря 2026 г.',
      'В этом учебном году: 2 ч · Всего: 12,5 ч',
      'Качество воды в реке Есиль',
      'Ресерч · Химия · Проверено 12 декабря 2026 г. · Защищено',
      'Волонтёрство · 20 декабря 2026 г. · QDM-7F3K-9Q2M',
      'Проверить: https://example.test/verify/QDM-7F3K-9Q2M',
      'Стр. 1 из 1',
    ])
      expect(pdf.pagesWith(text), text).toEqual([0])
    // Glyph 0 is the empty box of a letter that the font does not know.
    expect(pdf.pages[0]!.filter(({ glyphs }) => /^(?:.{4})*0000/.test(glyphs))).toEqual([])
    expect(pdf.links).toEqual(['https://example.test/verify/QDM-7F3K-9Q2M'])
  })

  it('goes on to more pages, with the number and the name of the student on each', async () => {
    const pdf = await render({ hours: sixtyHours })
    const count = pdf.doc.getPageCount()
    expect(count).toBeGreaterThan(2)
    expect(pdf.pages.flatMap((_, i) => pdf.pagesWith(`Стр. ${i + 1} из ${count}`))).toEqual(pdf.doc.getPageIndices())
    expect(pdf.pagesWith('Сейткали Аружан Ерланқызы')).toEqual(pdf.doc.getPageIndices())
    const pagesOfRows = sixtyHours.rows.map(({ title }) => pdf.pagesWith(title))
    expect(pagesOfRows.every((pages) => pages.length === 1)).toBe(true)
    expect(pagesOfRows.flat()).toEqual(pagesOfRows.flat().toSorted((a, b) => a - b))
    expect(offPaper(pdf)).toEqual([])
  })

  it('says on every page of a committee who has downloaded it, and never on my own', async () => {
    const theirs = await render({ hours: sixtyHours, watermark: WATERMARK })
    expect(theirs.pagesWith(WATERMARK)).toEqual(theirs.doc.getPageIndices())
    const mine = await render({ hours: sixtyHours })
    expect(mine.pagesWith('Выгружено', { part: true })).toEqual([])
    expect(mine.doc.getPageCount()).toBe(theirs.doc.getPageCount())
  })

  it('keeps everything on the paper, the longest names too', async () => {
    const institution =
      'Некоммерческое акционерное общество «Казахский национальный исследовательский технический университет имени К. И. Сәтбаева»'
    const watermark = `Выгружено: ${institution}, 27 дек. 2026 г.`
    const pdf = await render({
      watermark,
      holder: { name: 'Қ'.repeat(120), gradeLine: '9 класс', school: 'Школа '.repeat(25) },
      hours: {
        ...sixtyHours,
        rows: [{ title: 'Уборка двора '.repeat(9), date: '30 сентября 2026 г.', hours: '100,5 ч' }],
      },
      works: [{ ...work, title: 'Щ'.repeat(160), subject: 'Очень длинное название предмета '.repeat(5) }],
    })
    expect(offPaper(pdf)).toEqual([])
    // Several lines, and no word of the name is lost.
    expect(pdf.pagesWith(watermark)).toEqual([])
    for (const word of institution.split(' ')) expect(pdf.pagesWith(word, { part: true }), word).toContain(0)
  })

  it('has a word for every empty part', async () => {
    const pdf = await render({ hours: { ...sixtyHours, rows: [] }, works: [], certificates: [] })
    expect(pdf.doc.getPageCount()).toBe(1)
    expect(pdf.count('Пока нет записей.')).toBe(3)
    expect(pdf.pagesWith('Всего: 90 ч')).toEqual([0])
  })

  it('tells a program that lists files nothing about the student', async () => {
    const { doc } = await render({ watermark: WATERMARK })
    expect([doc.getTitle(), doc.getAuthor(), doc.getSubject(), doc.getKeywords()]).toEqual([
      'Портфолио',
      undefined,
      undefined,
      undefined,
    ])
  })

  it.each(['', '   ', '🎉🎉', 'a\u00ADb\u200Bc\nd\te', '\u0000\uFFFF', '=1+1', ')Tj <FFFF> Tj('])(
    'draws whatever somebody calls a work: %j',
    async (title) => {
      const pdf = await render({ works: [{ ...work, title }], watermark: title })
      expect(pdf.pagesWith('Ресерч · Химия · Проверено 12 декабря 2026 г. · Защищено')).toEqual([0])
    },
  )
})

describe.skipIf(!testFonts)('the letters of a PDF', () => {
  it('leaves out what a font cannot draw, and what it would draw though nobody sees it', async () => {
    const font = await embedded()
    expect(writable(' Есиль\u00AD:\u200B 🎉 вода\n\nи  лёд ', font)).toBe('Есиль: вода и лёд')
    // «й» typed as «и» and a breve
    expect(writable('Есильдi\u0306 и\u0306', font)).toBe('Есильдĭ й'.normalize('NFC'))
    expect(writable('ﬁ', font)).toMatch(/^(ﬁ|fi)$/)
  })

  it('breaks lines at words and cuts only a word that is longer than a line', async () => {
    const font = await embedded()
    const text = 'Влияние температуры на рост микрозелени в школьной теплице'
    const lines = wrap(text, font, 10, 120)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe(text)
    const long = wrap('да ' + 'Щ'.repeat(90) + ' нет', font, 10, 120)
    expect(long.join('').replace(/[^Щ]/g, '')).toBe('Щ'.repeat(90))
    expect([long[0], long.at(-1)!.endsWith('нет')]).toEqual(['да', true])
    for (const line of [...lines, ...long]) expect(font.widthOfTextAtSize(line, 10)).toBeLessThanOrEqual(120)
    expect(wrap('', font, 10, 120)).toEqual([])
  })
})
