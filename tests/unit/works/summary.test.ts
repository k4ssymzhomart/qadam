import { describe, expect, it } from 'vitest'
import { deriveSummary } from '@/features/works/summary'

const long =
  'Мы взяли пробы воды в пяти точках реки Есиль: у истока, у моста, рядом с пляжем, возле очистных сооружений и ниже города. ' +
  'В каждой пробе измерили жёсткость, кислотность и содержание нитратов, а потом сравнили их с нормами. ' +
  'Оказалось, что ниже города нитратов вдвое больше, чем у истока, и мы знаем почему.'

describe('deriveSummary', () => {
  it('leaves a short text alone', () => {
    expect(deriveSummary('Проверили воду в Есиле.')).toBe('Проверили воду в Есиле.')
    expect(deriveSummary('я'.repeat(280))).toBe('я'.repeat(280))
    expect(deriveSummary('')).toBe('')
    expect(deriveSummary(null)).toBe('') // an emptied description, as workDraftSchema gives it
  })

  it('makes one line of paragraphs', () => {
    expect(deriveSummary('Цель.\n\n  Метод и   результат.\n')).toBe('Цель. Метод и результат.')
  })

  it('cuts a long text between two words, within 280 characters', () => {
    const summary = deriveSummary(long)
    expect(long.length).toBeGreaterThan(280)
    expect(summary.length).toBeLessThanOrEqual(280)
    expect(summary.length).toBeGreaterThan(260)
    expect(summary.endsWith('…')).toBe(true)
    const kept = summary.slice(0, -1)
    expect(long.startsWith(kept)).toBe(true)
    expect(long.slice(kept.length)).toMatch(/^[\s,.:;]/) // the next word was not cut in two
  })

  it('uses all 280 characters when a word ends there', () => {
    const summary = deriveSummary(`${'я'.repeat(139)} ${'ю'.repeat(139)} ещё`)
    expect(summary).toBe(`${'я'.repeat(139)} ${'ю'.repeat(139)}…`)
    expect(summary).toHaveLength(280)
  })

  it('leaves no comma or full stop in front of the «…»', () => {
    expect(deriveSummary(`${'слово '.repeat(45)}конец. ${'слово '.repeat(10)}`)).toMatch(/[\p{L}»)]…$/u)
    expect(deriveSummary(`${'я'.repeat(270)}, — ${'ю'.repeat(50)}`)).toBe(`${'я'.repeat(270)}…`)
  })

  it('cuts a word that is longer than the whole summary, but never an emoji', () => {
    expect(deriveSummary('я'.repeat(400))).toBe(`${'я'.repeat(279)}…`)
    expect(deriveSummary(`Я ${'ю'.repeat(400)}`)).toHaveLength(280)
    const emoji = deriveSummary('😀'.repeat(200))
    expect(emoji).toBe(`${'😀'.repeat(139)}…`)
    expect(emoji).not.toMatch(/[\uD800-\uDBFF]…/)
  })
})
