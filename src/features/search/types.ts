// One search over everything a person may see (P5) [F5.1]. The database decides what comes back.
export const SEARCH_SECTIONS = ['initiatives', 'works', 'hackathons', 'teams', 'profiles'] as const
export type SearchSection = (typeof SEARCH_SECTIONS)[number]
export type SearchHit = {
  id: string
  title: string
  subtitle: string | null
  /** A screen this role can open; null: the row is no link */
  href: string | null
}
export type SearchGroup = { section: SearchSection; hits: SearchHit[] }
