import { describe, expect, it } from 'vitest'
import { searchSchema } from '@/features/search/schemas'
import { isSearchable, parseSearch, searchHref, tidySearch } from '@/features/search/state'
import { fieldErrors } from '@/features/works/field-errors'

const errors = (input: unknown) => {
  const result = searchSchema.safeParse(input)
  if (result.success) return {}
  return Object.fromEntries(Object.entries(fieldErrors(result.error)).map(([field, e]) => [field, e!.key]))
}

describe('searchSchema', () => {
  it('takes what somebody types, tidied, in one section or in all', () => {
    expect(searchSchema.parse({ q: '  вода   в \n Есиле ', section: 'works' })).toEqual({
      q: 'вода в Есиле',
      section: 'works',
    })
    expect(searchSchema.parse({ q: 'эк' }).section).toBe('all')
  })

  it('needs two characters that somebody can see', () => {
    for (const q of ['', ' ', 'я', ' я ', '🌱', '\u200Bя', '\u0000я', 'я\u00AD', 'я\u200D'])
      expect(errors({ q })).toEqual({ q: 'search.minChars' })
    for (const q of ['эк', '🌱🌊', 'c#', '10', 'я я']) expect(errors({ q })).toEqual({})
  })

  it('takes 100 characters and no more', () => {
    expect(errors({ q: 'я'.repeat(100) })).toEqual({})
    expect(errors({ q: 'я'.repeat(101) })).toEqual({ q: 'errors.invalid_input' })
  })

  it('knows its sections and wants a text', () => {
    expect(errors({ q: 'вода', section: 'people' })).toEqual({ section: 'errors.invalid_input' })
    expect(errors({ q: 42 })).toEqual({ q: 'errors.invalid_input' })
    expect(errors(null)).toEqual({ '': 'errors.invalid_input' })
  })
})

describe('what the field sends', () => {
  it('is cut at 100 characters, never through one of them, so that a pasted page is no mistake', () => {
    expect(tidySearch('я'.repeat(500))).toBe('я'.repeat(100))
    expect(tidySearch('🌱'.repeat(150))).toBe('🌱'.repeat(100))
    expect(errors({ q: tidySearch('🌱 '.repeat(150)) })).toEqual({})
  })

  it('loses the soft hyphens of our own Kazakh words', () => {
    expect(tidySearch('Волон\u00ADтёр\u00ADлік')).toBe('Волонтёрлік')
    expect(searchSchema.parse({ q: 'Волон\u00ADтёр\u00ADлік' }).q).toBe('Волонтёрлік')
  })

  it('knows when there is something to search for', () => {
    expect(['', 'я', ' ', 'эк'].map(isSearchable)).toEqual([false, false, false, true])
  })
})

describe('the address of /search', () => {
  it('goes there and back', () => {
    for (const state of [
      { q: '', section: 'all' },
      { q: 'вода & Есиль', section: 'all' },
      { q: 'c++ 100% #1', section: 'hackathons' },
    ] as const) {
      const url = new URL(searchHref(state), 'http://n')
      expect(url.pathname).toBe('/search')
      expect(parseSearch(Object.fromEntries(url.searchParams))).toEqual(state)
    }
    expect(searchHref({ q: '', section: 'all' })).toBe('/search')
    expect(searchHref({ q: 'эко', section: 'works' })).toBe('/search?q=%D1%8D%D0%BA%D0%BE&s=works')
  })

  it('keeps a single letter in the field and ignores what nobody could have chosen', () => {
    expect(parseSearch({ q: 'я', s: 'people' })).toEqual({ q: 'я', section: 'all' })
    expect(parseSearch({ q: ['вода', 'лес'], s: ['works', 'teams'] })).toEqual({ q: 'вода', section: 'works' })
    expect(parseSearch({})).toEqual({ q: '', section: 'all' })
  })
})
