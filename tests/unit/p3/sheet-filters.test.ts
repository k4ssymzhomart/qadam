import { describe, expect, it } from 'vitest'
import { emptyFilters, FEED_PAGE, type FeedFilters } from '@/features/volunteer/feed-filters'
import {
  activeSheetFilters,
  clearSheet,
  feedAddress,
  isFiltered,
  normalizeFilters,
} from '@/features/volunteer/sheet-filters'

const filters = (patch: Partial<FeedFilters> = {}): FeedFilters => ({ ...emptyFilters, ...patch })

describe('the address of the feed (P3-S1)', () => {
  it('holds the choices, and nothing for the plain list', () => {
    expect(feedAddress(filters())).toBe('/volunteer')
    expect(feedAddress(filters({ when: 'week', spots: 'free' }))).toBe('/volunteer?when=week&spots=free')
  })

  it('counts a range without a day as any date', () => {
    expect(normalizeFilters(filters({ when: 'range' })).when).toBeNull()
    expect(normalizeFilters(filters({ when: 'range', from: '2026-12-20' }))).toMatchObject({
      when: 'range',
      from: '2026-12-20',
    })
  })
})

describe('the choices of the sheet', () => {
  const all = filters({
    seg: 'all',
    q: 'парк',
    n: 90,
    when: 'month',
    format: 'hybrid',
    spots: '10',
    organiser: 'school',
    categories: ['ecology', 'animals'],
  })

  it('get a chip each that takes only itself off and starts from the first page', () => {
    const active = activeSheetFilters(all)
    expect(active.map(({ key }) => key)).toEqual([
      'when',
      'format',
      'spots',
      'organiser',
      'category-ecology',
      'category-animals',
    ])
    expect(active.find(({ key }) => key === 'category-ecology')!.without).toEqual({
      ...all,
      n: FEED_PAGE,
      categories: ['animals'],
    })
    expect(active[0]!.without).toMatchObject({ when: null, format: 'hybrid', q: 'парк' })
  })

  it('that have a quick chip get no second one', () => {
    expect(activeSheetFilters(filters({ when: 'week', format: 'online', spots: 'free' }))).toEqual([])
  })

  it('go with the reset, the search stays', () => {
    expect(clearSheet(all)).toEqual(filters({ q: 'парк' }))
  })
})

it('a list is filtered by a search or by a choice, not by its length', () => {
  expect(isFiltered(filters({ n: 60 }))).toBe(false)
  expect(isFiltered(filters({ q: 'парк' }))).toBe(true)
  expect(isFiltered(filters({ categories: ['it'] }))).toBe(true)
})
