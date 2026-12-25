// The filters of /volunteer and their address (docs/02 §7.6). Isomorphic: the page parses, the chips and the sheet write.
import { categoryKeys, type Category } from '@/config/categories'
import { almatyDayStart, almatyMonthRange, almatyWeekRange } from '@/lib/almaty'
import type { InitiativeFormat } from './types'

const SEGMENTS = ['all', 'mine'] as const
const WHEN = ['today', 'week', 'month', 'range'] as const
const FORMATS = ['offline', 'online', 'hybrid'] as const satisfies readonly InitiativeFormat[]
const SPOTS = ['free', '10'] as const
const ORGANISERS = ['teachers', 'school', 'students'] as const

export type FeedFilters = {
  seg: (typeof SEGMENTS)[number]
  when: (typeof WHEN)[number] | null
  /** YYYY-MM-DD, only with `when: 'range'`; either end may be missing */
  from?: string
  to?: string
  format: InitiativeFormat | null
  spots: (typeof SPOTS)[number] | null
  organiser: (typeof ORGANISERS)[number] | null
  categories: Category[]
  q: string
  /** How many cards the page shows */
  n: number
}

export const FEED_PAGE = 30
/** The last whole page below PostgREST's 1,000 rows per request. */
export const FEED_MAX = 990
const SEARCH_MAX = 60

export const emptyFilters: FeedFilters = {
  seg: 'all',
  when: null,
  format: null,
  spots: null,
  organiser: null,
  categories: [],
  q: '',
  n: FEED_PAGE,
}

type SearchParams = Record<string, string | string[] | undefined>

const list = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value]
const oneOf = <T extends string>(options: readonly T[], value: string | undefined): T | null =>
  options.find((option) => option === value) ?? null

/** A real day of this century, else undefined: the database refuses years beyond its calendar. */
function parseDay(value: string | undefined): string | undefined {
  if (!value || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return undefined
  const day = new Date(`${value}T00:00:00Z`)
  // Date rolls 31 February over into March: only a value that reads back unchanged was real.
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value) ? value : undefined
}

function parseCount(value: string | undefined): number {
  const wanted = value && /^\d{1,6}$/.test(value) ? Number(value) : 0
  return Math.min(Math.max(Math.ceil(wanted / FEED_PAGE) * FEED_PAGE, FEED_PAGE), FEED_MAX)
}

/** Text that is safe inside `or(title.ilike.%…%)`: without the syntax of PostgREST and LIKE. */
export function sanitizeSearch(q: string): string {
  const text = q
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .replace(/[%_,()*\\:.]/g, '')
    .replace(/ +/g, ' ')
    .trim()
  return [...text].slice(0, SEARCH_MAX).join('').trim()
}

/** Anything the page did not write itself counts as «not chosen». */
export function parseFeedFilters(searchParams: SearchParams): FeedFilters {
  const first = (key: string) => list(searchParams[key])[0]
  const chosen = new Set(list(searchParams.cat))
  const filters: FeedFilters = {
    seg: oneOf(SEGMENTS, first('seg')) ?? 'all',
    when: oneOf(WHEN, first('when')),
    format: oneOf(FORMATS, first('format')),
    spots: oneOf(SPOTS, first('spots')),
    organiser: oneOf(ORGANISERS, first('org')),
    categories: categoryKeys.filter((key) => chosen.has(key)),
    q: sanitizeSearch(first('q') ?? ''),
    n: parseCount(first('n')),
  }
  if (filters.when !== 'range') return filters

  let from = parseDay(first('from'))
  let to = parseDay(first('to'))
  if (!from && !to) return { ...filters, when: null }
  if (from && to && from > to) [from, to] = [to, from]
  return { ...filters, ...(from && { from }), ...(to && { to }) }
}

/** The address of these filters; defaults are left out. */
export function serializeFeedFilters(filters: FeedFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.seg !== 'all') params.set('seg', filters.seg)
  if (filters.when) params.set('when', filters.when)
  if (filters.when === 'range') {
    if (filters.from) params.set('from', filters.from)
    if (filters.to) params.set('to', filters.to)
  }
  if (filters.format) params.set('format', filters.format)
  if (filters.spots) params.set('spots', filters.spots)
  if (filters.organiser) params.set('org', filters.organiser)
  for (const category of filters.categories) params.append('cat', category)
  if (filters.q) params.set('q', filters.q)
  if (filters.n !== FEED_PAGE) params.set('n', String(filters.n))
  return params
}

/** «Фильтры {n}»: the choices of the sheet. The search and the segment are visible on their own. */
export const countActiveFilters = (f: FeedFilters): number =>
  [f.when, f.format, f.spots, f.organiser, f.categories.length > 0].filter(Boolean).length

/** The quick chips of the filter bar */
export type FeedChip = 'week' | 'offline' | 'online' | 'spots'

export function isChipOn(filters: FeedFilters, chip: FeedChip): boolean {
  switch (chip) {
    case 'week':
      return filters.when === 'week'
    case 'spots':
      return filters.spots === 'free'
    default:
      return filters.format === chip
  }
}

/** The filters after a tap on a chip, from the first page again. */
export function toggleChip(filters: FeedFilters, chip: FeedChip): FeedFilters {
  const on = !isChipOn(filters, chip)
  const next = { ...filters, n: FEED_PAGE }
  switch (chip) {
    case 'week':
      return { ...next, when: on ? 'week' : null, from: undefined, to: undefined }
    case 'spots':
      return { ...next, spots: on ? 'free' : null }
    default:
      return { ...next, format: on ? chip : null }
  }
}

/** When the action has to start: from ≤ starts_at < to; null when the date does not matter. */
export function filterRange(filters: FeedFilters, now: Date): { from: Date | null; to: Date | null } | null {
  const nextDay = (d: Date) => new Date(d.getTime() + 86_400_000)
  switch (filters.when) {
    case 'today': {
      const from = almatyDayStart(now)
      return { from, to: nextDay(from) }
    }
    case 'week':
      return almatyWeekRange(now)
    case 'month':
      return almatyMonthRange(now)
    case 'range': {
      const start = (day: string) => new Date(`${day}T00:00:00+05:00`)
      return {
        from: filters.from ? start(filters.from) : null,
        to: filters.to ? nextDay(start(filters.to)) : null,
      }
    }
    default:
      return null
  }
}
