import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { insertPhrase, useReviewDraft } from '@/components/works/review-draft'

// What a teacher has typed is theirs: a phrase only adds, and nothing but `clear` takes anything away (P5-S5).
const PHRASE = 'Добавь источники'
/** The text with the caret as «|» */
const insert = (marked: string) => {
  const at = marked.indexOf('|')
  const { text, caret } = insertPhrase(marked.replace('|', ''), PHRASE, at)
  return `${text.slice(0, caret)}|${text.slice(caret)}`
}

describe('insertPhrase', () => {
  it.each([
    ['an empty field', '|', `${PHRASE}|`],
    ['the end of a sentence', 'Хорошо.|', `Хорошо.\n${PHRASE}|`],
    ['the end of a line that was just begun', 'Хорошо.\n|', `Хорошо.\n${PHRASE}|`],
    ['the start of the text', '|Хорошо.', `${PHRASE}|\nХорошо.`],
    ['between two sentences', 'Хорошо.| Дальше.', `Хорошо. \n${PHRASE}|\nДальше.`],
    ['inside a word: it is not torn apart', 'Хоро|шо.', `Хорошо.\n${PHRASE}|`],
    ['between two lines', 'Раз|\nДва', `Раз\n${PHRASE}|\nДва`],
    ['an empty line between two lines', 'Раз\n|\nДва', `Раз\n${PHRASE}|\nДва`],
  ])('%s', (_, before, after) => {
    expect(insert(before)).toBe(after)
  })

  it('keeps every character that was typed, wherever the caret stands', () => {
    const typed = 'Сильная методика,  но\n\nмало данных 😊.\n'
    for (let at = 0; at <= typed.length; at++) {
      const { text, caret } = insertPhrase(typed, PHRASE, at)
      expect(text.slice(caret - PHRASE.length, caret)).toBe(PHRASE)
      expect((text.slice(0, caret - PHRASE.length) + text.slice(caret)).replaceAll('\n', '')).toBe(
        typed.replaceAll('\n', ''),
      )
    }
  })

  it('a second phrase goes below the first', () => {
    const first = insertPhrase('Хорошо.', PHRASE, 7)
    expect(insertPhrase(first.text, 'Отличная работа', first.caret).text).toBe(`Хорошо.\n${PHRASE}\nОтличная работа`)
  })
})

describe('useReviewDraft', () => {
  it('starts with the decision of the button that opened the panel, and that alone is no draft', () => {
    const { result } = renderHook(() => useReviewDraft('needs_revision'))
    expect(result.current.value).toEqual({
      decision: 'needs_revision',
      grade: null,
      comment: '',
      defended: null,
      defendedOn: null,
    })
    act(() => result.current.change('decision', 'reviewed'))
    expect(result.current.dirty).toBe(false)
    act(() => result.current.change('comment', '  \n'))
    expect(result.current.dirty).toBe(false)
  })

  it.each([
    ['grade', 4],
    ['comment', 'Хорошо'],
    ['defended', false],
    ['defendedOn', ''],
  ] as const)('%s makes it one, and clear() empties everything', (field, value) => {
    const { result } = renderHook(() => useReviewDraft())
    act(() => result.current.change(field, value))
    expect(result.current.dirty).toBe(true)
    act(() => result.current.clear())
    expect(result.current.dirty).toBe(false)
    expect(result.current.value.decision).toBe('reviewed')
  })
})
