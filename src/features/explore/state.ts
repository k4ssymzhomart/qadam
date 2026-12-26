// The address of the showcase (P4-S17). Isomorphic: the page parses, the chips, the search and «Показать ещё» write.
import { first, oneOf, parsePage, type SearchParams } from '@/features/works/feed-state'
import { tidyLine } from '@/features/works/text'

const CHIPS = ['all', 'works', 'projects', 'research', 'volunteering', 'hackathons'] as const

export type ExploreState = {
  /** `works` has no chip in the row: projects and research together, where «Все ›» of the section «Работы» leads. */
  chip: (typeof CHIPS)[number]
  /** As somebody typed it, a single character too; `exploreQuery` says what to search for. */
  q: string
  /** Under a chip only: the sections of «Все» lead to their chip. */
  page: number
}

export const EXPLORE_PAGE = 24
export const EXPLORE_QUERY_MIN = 2
const QUERY_MAX = 100

/** What somebody typed, in the form that the address keeps */
export const tidyQuery = (typed: string): string => [...tidyLine(typed)].slice(0, QUERY_MAX).join('').trim()

export function parseExplore(searchParams: SearchParams): ExploreState {
  const chip = oneOf(CHIPS, first(searchParams.chip)) ?? 'all'
  return {
    chip,
    q: tidyQuery(first(searchParams.q) ?? ''),
    page: chip === 'all' ? 1 : parsePage(first(searchParams.page)),
  }
}

/** null: nothing to search for yet, the page says «Введи хотя бы 2 символа» under a single one. */
export const exploreQuery = ({ q }: Pick<ExploreState, 'q'>): string | null =>
  [...q].length >= EXPLORE_QUERY_MIN ? q : null

/** The address of this state; defaults are left out. */
export function exploreHref({ chip, q, page }: ExploreState): string {
  const params = new URLSearchParams()
  if (chip !== 'all') params.set('chip', chip)
  if (q) params.set('q', q)
  if (chip !== 'all' && page > 1) params.set('page', String(page))
  const query = params.toString()
  return query ? `/explore?${query}` : '/explore'
}
