// The filters of /volunteer as PostgREST filters on `initiative_feed` (P3 §5.8). One function for the list and for the
// count in «Показать {n}», so that both always agree.
import 'server-only'
import { filterRange, sanitizeSearch, type FeedFilters } from './feed-filters'

/** The few methods of a supabase-js query that are needed here, whatever it selects */
interface Filterable<Q> {
  eq(column: string, value: unknown): Q
  gte(column: string, value: unknown): Q
  lt(column: string, value: unknown): Q
  in(column: string, values: readonly unknown[]): Q
  or(filters: string): Q
}

const PLACES = { free: 'capacity.is.null,spots_left.gt.0', '10': 'capacity.is.null,spots_left.gte.10' } as const

export function applyFeedFilters<Q extends Filterable<Q>>(query: Q, filters: FeedFilters, now: Date): Q {
  let q = query.eq('status', 'published').gte('ends_at', now.toISOString())

  const range = filterRange(filters, now)
  if (range?.from) q = q.gte('starts_at', range.from.toISOString())
  if (range?.to) q = q.lt('starts_at', range.to.toISOString())
  if (filters.format) q = q.eq('format', filters.format)
  if (filters.spots) q = q.or(PLACES[filters.spots])
  if (filters.categories.length > 0) q = q.in('category', filters.categories)

  if (filters.organiser === 'school') q = q.eq('organized_by_school', true)
  if (filters.organiser === 'students') q = q.eq('proposed_by_student', true).eq('organized_by_school', false)
  if (filters.organiser === 'teachers') q = q.eq('proposed_by_student', false).eq('organized_by_school', false)

  // Already clean when it comes from the address; this keeps it safe inside `or()` whoever calls.
  const words = sanitizeSearch(filters.q)
  if (words) q = q.or(`title.ilike.%${words}%,summary.ilike.%${words}%`)
  return q
}
