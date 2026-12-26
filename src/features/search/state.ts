// The address of /search, `?q=&s=` (P5 §6.2.10), and what counts as something to search for. Isomorphic: the page parses,
// the screen writes.
import { tidyQuery } from '@/features/explore/state'
import { first, oneOf, type SearchParams } from '@/features/works/feed-state'
import { SEARCH_SECTIONS } from './types'

/** The chips in their order */
export const SEARCH_CHIPS = ['all', ...SEARCH_SECTIONS] as const
export type SearchChip = (typeof SEARCH_CHIPS)[number]
export type SearchState = { q: string; section: SearchChip }

const QUERY_MIN = 2

/** Kazakh words on our own screens hold soft hyphens, and a browser copies them: nothing is found with them. */
export const unhyphened = (text: string) => text.replace(/\u00AD/g, '')
/** What somebody has typed or pasted, as an address keeps it and an action takes it: one line, at most 100 characters */
export const tidySearch = (typed: string): string => tidyQuery(unhyphened(typed))
/** Two characters are enough to search for. An emoji is one; a mark that nobody sees is none. */
export const isSearchable = (q: string): boolean =>
  [...q.replace(/\p{Default_Ignorable_Code_Point}/gu, '').trim()].length >= QUERY_MIN

/** A single letter stays in the field, and the screen says that two are needed. */
export const parseSearch = (searchParams: SearchParams): SearchState => ({
  q: tidySearch(first(searchParams.q) ?? ''),
  section: oneOf(SEARCH_CHIPS, first(searchParams.s)) ?? 'all',
})

export function searchHref({ q, section }: SearchState): string {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (section !== 'all') params.set('s', section)
  const query = params.toString()
  return query ? `/search?${query}` : '/search'
}
