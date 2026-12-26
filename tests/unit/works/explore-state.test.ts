import { describe, expect, it } from 'vitest'
import { EXPLORE_PAGE, exploreHref, exploreQuery, parseExplore, type ExploreState } from '@/features/explore/state'

const start: ExploreState = { chip: 'all', q: '', page: 1 }

describe('parseExplore', () => {
  it('starts with everything', () => {
    expect(parseExplore({})).toEqual(start)
    expect(EXPLORE_PAGE).toBe(24)
  })

  it('reads the address', () => {
    expect(parseExplore({ chip: 'research', q: ' вода   Есиль ', page: '2' })).toEqual({
      chip: 'research',
      q: 'вода Есиль',
      page: 2,
    })
  })

  it('takes no notice of what the page did not write', () => {
    for (const params of [{ chip: 'mine' }, { page: '0' }, { page: 'x' }, { q: '   ' }, { q: ['', 'вода'] }])
      expect(parseExplore(params)).toEqual(start)
  })

  it('has no second page under «Все»: every section leads to its chip', () => {
    expect(parseExplore({ page: '3' }).page).toBe(1)
    expect(parseExplore({ chip: 'projects', page: '3' }).page).toBe(3)
  })

  it('cuts a very long search', () => {
    expect(parseExplore({ q: 'я'.repeat(5000) }).q.length).toBeLessThanOrEqual(100)
    expect(parseExplore({ q: '\u0000вода' }).q).toBe('вода')
  })
})

describe('exploreQuery', () => {
  it('searches from two characters on; the field keeps the single one', () => {
    expect(parseExplore({ q: 'в' }).q).toBe('в')
    expect(exploreQuery(parseExplore({ q: 'в' }))).toBeNull()
    expect(exploreQuery(parseExplore({ q: 'pH' }))).toBe('pH')
    expect(exploreQuery(start)).toBeNull()
  })
})

describe('exploreHref', () => {
  it('leaves the defaults out', () => {
    expect(exploreHref(start)).toBe('/explore')
    expect(exploreHref({ chip: 'volunteering', q: '', page: 1 })).toBe('/explore?chip=volunteering')
    expect(exploreHref({ chip: 'projects', q: 'вода & лёд', page: 2 })).toBe(
      `/explore?${new URLSearchParams({ chip: 'projects', q: 'вода & лёд', page: '2' })}`,
    )
    expect(exploreHref({ chip: 'all', q: '', page: 4 })).toBe('/explore')
  })

  it('reads back what it wrote', () => {
    for (const chip of ['all', 'projects', 'research', 'volunteering', 'hackathons'] as const)
      for (const q of ['', 'в', 'вода + лёд & 100%'])
        for (const page of ['1', '3']) {
          const state = parseExplore({ chip, q, page })
          expect(
            parseExplore(Object.fromEntries(new URL(exploreHref(state), 'https://example.org').searchParams)),
          ).toEqual(state)
        }
  })
})
