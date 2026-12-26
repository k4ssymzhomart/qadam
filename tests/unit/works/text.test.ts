import { describe, expect, it } from 'vitest'
import { fits, tidyLine } from '@/features/works/text'

describe('fits', () => {
  it.each(['Я и ты', 'Мы и я', 'AI и я', 'Дом 2', '1 + 1', 'Жер 🌍', 'Қадам', '👩‍👩‍👧 семья'])(
    'counts what is written in «%s»',
    (text) => {
      expect(fits(tidyLine(text), 5, 160)).toBe(true)
    },
  )

  it('counts an emoji as one character for the minimum', () => {
    expect(fits('🌍', 1, 10)).toBe(true)
    expect(fits('🌍🌍', 3, 10)).toBe(false)
  })

  it.each([
    ['a Hangul filler, the «empty nick»', '\u3164'],
    ['an empty Braille cell', '\u2800'],
    ['a soft hyphen', '\u00AD'],
    ['a direction mark', '\u200E'],
    ['a joiner', '\u200D'],
    ['a grapheme joiner', '\u034F'],
    ['a Khmer vowel nobody draws', '\u17B4'],
    ['a tag character', '\u{E0041}'],
  ])('a name that consists of %s is no name', (_, sign) => {
    expect(fits(tidyLine(sign.repeat(6)), 2, 80)).toBe(false)
    expect(fits(tidyLine(`${sign}${sign} ${sign}${sign}`), 2, 80)).toBe(false)
    expect(fits(tidyLine(`${sign}Клуб${sign}`), 2, 80)).toBe(true)
  })
})
