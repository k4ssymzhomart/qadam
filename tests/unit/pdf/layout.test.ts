// @vitest-environment node
import type { PDFFont } from 'pdf-lib'
import { beforeAll, describe, expect, it } from 'vitest'
import { balance, fitLines, fitSize, wrapLines } from '@/lib/pdf/layout'
import { embedded, testFonts } from '../export/read-pdf'

const TITLE =
  'Исследование качества питьевой воды в реке Есиль и её притоках в черте города Астаны: сравнение результатов весенних и осенних замеров'

describe.skipIf(!testFonts)('words in fixed places of a page', () => {
  let font: PDFFont
  beforeAll(async () => {
    font = await embedded()
  })
  const wide = (text: string, size: number) => font.widthOfTextAtSize(text, size)

  describe('fitSize', () => {
    it('is the largest half point at which the text is one line', () => {
      const size = fitSize(TITLE, font, 28, 5, 640)
      expect(size % 0.5).toBe(0)
      expect(wide(TITLE, size)).toBeLessThanOrEqual(640)
      expect(wide(TITLE, size + 0.5)).toBeGreaterThan(640)
    })

    it('stays between the two sizes', () => {
      expect(fitSize('Ян Ли', font, 28, 18, 640)).toBe(28)
      expect(fitSize('', font, 28, 18, 640)).toBe(28)
      expect(fitSize(TITLE, font, 28, 18, 640)).toBe(18)
    })

    it('does not count what the font cannot write', () => {
      expect(fitSize(`${TITLE} 🎉`, font, 28, 5, 640)).toBe(fitSize(TITLE, font, 28, 5, 640))
    })
  })

  describe('wrapLines', () => {
    it('keeps every word while there is room', () => {
      const lines = wrapLines(TITLE, font, 14, 300)
      expect(lines.length).toBeGreaterThan(2)
      expect(lines.join(' ')).toBe(TITLE)
      expect(wrapLines(TITLE, font, 14, 300, lines.length)).toEqual(lines)
      for (const line of lines) expect(wide(line, 14)).toBeLessThanOrEqual(300)
    })

    it.each([1, 2, 3])('ends the last of %i lines in «…» when there is more', (most) => {
      const lines = wrapLines(TITLE, font, 14, 300, most)
      expect(lines).toHaveLength(most)
      expect(lines.at(-1)).toMatch(/[\p{L}\p{N}]…$/u)
      expect(TITLE.startsWith(lines.join(' ').slice(0, -1))).toBe(true)
      for (const line of lines) expect(wide(line, 14)).toBeLessThanOrEqual(300)
    })

    it('leaves no comma and no opened quotation mark before «…»', () => {
      expect(wrapLines('Вода, «Есиль»', font, 14, wide('Вода, «', 14), 1)).toEqual(['Вода…'])
      expect(wrapLines('Вода, земля', font, 14, wide('Вода, зем', 14), 1)).toEqual(['Вода…'])
    })

    it('cuts a word that is wider than the line', () => {
      const lines = wrapLines('Щ'.repeat(90), font, 14, 300, 2)
      expect(lines).toHaveLength(2)
      expect(lines[1]).toMatch(/^Щ+…$/)
      for (const line of lines) expect(wide(line, 14)).toBeLessThanOrEqual(300)
    })

    it('makes no line of nothing', () => expect(wrapLines('  ', font, 14, 300, 2)).toEqual([]))
  })

  describe('fitLines', () => {
    it('does not shrink what fits', () => {
      expect(fitLines('Сбор макулатуры', font, 14, 12, 300, 1)).toEqual({ size: 14, lines: ['Сбор макулатуры'] })
    })

    it('shrinks only as far as every word needs', () => {
      const { size, lines } = fitLines(TITLE, font, 14, 6, 300, 3)
      expect(size).toBeGreaterThan(6)
      expect(size).toBeLessThan(14)
      expect(lines.join(' ')).toBe(TITLE)
      expect(wrapLines(TITLE, font, size + 0.5, 300).length).toBeGreaterThan(3)
    })

    it('cuts at the smallest size', () => {
      const { size, lines } = fitLines(TITLE, font, 14, 12, 300, 2)
      expect(size).toBe(12)
      expect(lines).toHaveLength(2)
      expect(lines[1]).toMatch(/…$/)
    })
  })

  describe('balance', () => {
    it('makes centred lines about equally long, without one more line or another word', () => {
      const text = 'за участие в волонтёрской акции «Сбор макулатуры в школе» и порядок после неё'
      const lines = wrapLines(text, font, 14, 480)
      expect(lines).toHaveLength(2)
      const even = balance(lines, font, 14, 480)
      expect(even).toHaveLength(2)
      expect(even.join(' ')).toBe(text)
      const uneven = ([a, b]: string[]) => Math.abs(wide(a!, 14) - wide(b!, 14))
      expect(uneven(even)).toBeLessThan(uneven(lines))
      expect(Math.max(...even.map((line) => wide(line, 14)))).toBeLessThanOrEqual(480)
    })

    it('leaves one line alone, and a word without spaces as it was cut', () => {
      expect(balance(['Сбор'], font, 14, 480)).toEqual(['Сбор'])
      expect(balance([], font, 14, 480)).toEqual([])
      const cut = wrapLines('Щ'.repeat(90), font, 14, 480)
      expect(balance(cut, font, 14, 480)).toEqual(cut)
    })
  })
})
