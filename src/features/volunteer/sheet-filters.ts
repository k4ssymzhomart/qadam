// What the filter sheet has chosen, next to the quick chips of the feed (docs/02 §7.6). Isomorphic and without words.
import type { Category } from '@/config/categories'
import { countActiveFilters, FEED_PAGE, parseFeedFilters, serializeFeedFilters, type FeedFilters } from './feed-filters'

/** The same filters as the page will read them from the address: a range without a day counts as «any date». */
export function normalizeFilters(filters: FeedFilters): FeedFilters {
  const params = serializeFeedFilters(filters)
  return parseFeedFilters(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])))
}

export function feedAddress(filters: FeedFilters): string {
  const query = serializeFeedFilters(filters).toString()
  return query ? `/volunteer?${query}` : '/volunteer'
}

/** «Сбросить» in the sheet: the search and the segment stay. */
export const clearSheet = (filters: FeedFilters): FeedFilters => ({
  seg: filters.seg,
  q: filters.q,
  n: FEED_PAGE,
  when: null,
  format: null,
  spots: null,
  organiser: null,
  categories: [],
})

/** Something hides actions of the school from the list */
export const isFiltered = (filters: FeedFilters) => filters.q !== '' || countActiveFilters(filters) > 0

export type SheetFilter =
  | { kind: 'when'; value: 'today' | 'month' | 'range' }
  | { kind: 'format'; value: 'hybrid' }
  | { kind: 'spots'; value: '10' }
  | { kind: 'organiser'; value: NonNullable<FeedFilters['organiser']> }
  | { kind: 'category'; value: Category }
export type ActiveSheetFilter = SheetFilter & { key: string; without: FeedFilters }

/** The choices no quick chip shows. Each gets a chip of its own that takes it off again. */
export function activeSheetFilters(filters: FeedFilters): ActiveSheetFilter[] {
  const base = { ...filters, n: FEED_PAGE }
  const active: ActiveSheetFilter[] = []
  if (filters.when && filters.when !== 'week')
    active.push({
      key: 'when',
      kind: 'when',
      value: filters.when,
      without: { ...base, when: null, from: undefined, to: undefined },
    })
  if (filters.format === 'hybrid')
    active.push({ key: 'format', kind: 'format', value: filters.format, without: { ...base, format: null } })
  if (filters.spots === '10')
    active.push({ key: 'spots', kind: 'spots', value: filters.spots, without: { ...base, spots: null } })
  if (filters.organiser)
    active.push({
      key: 'organiser',
      kind: 'organiser',
      value: filters.organiser,
      without: { ...base, organiser: null },
    })
  for (const value of filters.categories)
    active.push({
      key: `category-${value}`,
      kind: 'category',
      value,
      without: { ...base, categories: filters.categories.filter((category) => category !== value) },
    })
  return active
}
