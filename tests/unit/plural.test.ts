import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'

// docs/03 §10.3: RU one/few/many/other (other covers fractions), KK and EN one/other.
const patterns = {
  ru: '{count, plural, one {# час} few {# часа} many {# часов} other {# часа}}',
  kk: '{count, plural, one {# сағат} other {# сағат}}',
  en: '{count, plural, one {# hour} other {# hours}}',
} as const

const hours = (locale: keyof typeof patterns, count: number) =>
  createTranslator({ locale, messages: { hours: patterns[locale] } })('hours', { count })

describe('ICU plurals', () => {
  it('uses the four Russian categories', () => {
    expect(hours('ru', 1)).toBe('1 час')
    expect(hours('ru', 2)).toBe('2 часа')
    expect(hours('ru', 5)).toBe('5 часов')
    expect(hours('ru', 1.5)).toBe('1,5 часа')
    expect(hours('ru', 21)).toBe('21 час')
  })

  it('uses one/other in Kazakh and English', () => {
    expect(hours('kk', 1)).toBe('1 сағат')
    expect(hours('kk', 5)).toBe('5 сағат')
    expect(hours('en', 1)).toBe('1 hour')
    expect(hours('en', 2)).toBe('2 hours')
  })
})
