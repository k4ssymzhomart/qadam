// The filters of /committee (P5-S9): their address, and what `committee_search` is asked for (docs/03 §15.3). Isomorphic and
// without words: the page parses, the sheet writes, and whoever asks the database brings the names of the directions.
import { categoryKeys, type Category } from '@/config/categories'
import type { WorkSubject } from '@/config/subjects'
import type { CertificateKind } from '@/features/certificates/types'
import { isSearchable, tidySearch, unhyphened } from '@/features/search/state'
import { first, parsePage, type SearchParams } from '@/features/works/feed-state'
import { tidyLine } from '@/features/works/text'
import type { Database } from '@/lib/supabase/types'
import { COMMITTEE_GRADES, HOURS_STEPS, type CommitteeQuery } from './types'

/** One page of the search */
export const COMMITTEE_PAGE = 20
/** In the order of the sheet: what says most comes first */
export const ACHIEVEMENTS = [
  'project_defense',
  'hackathon',
  'volunteer_hours',
  'participation',
  'award',
] as const satisfies readonly CertificateKind[]

export const emptyCommitteeQuery: CommitteeQuery = {
  q: '',
  directions: [],
  skills: [],
  topics: [],
  achievements: [],
  hours: null,
  gradeMin: null,
  gradeMax: null,
  school: null,
  page: 1,
}

// The address ------------------------------------------------------------------------------------------------------

const TERMS_MAX = 10
/** The database drops a longer tag (`private.normalize_tags`). */
const TERM_MAX = 40
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** Skills and topics as profiles and works hold them: lower case, each once. A comma ends one; «c#» and «c++» stay. */
export const tidyTerms = (typed: readonly string[]): string[] =>
  [
    ...new Set(
      typed
        .flatMap((text) => text.split(/[,;\n]/))
        .map((word) => tidyLine(unhyphened(word)).replace(/^#+ ?/, '').toLowerCase())
        .filter((word) => word && word.length <= TERM_MAX),
    ),
  ].slice(0, TERMS_MAX)

const list = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value]
const chosenOf = <T extends string>(options: readonly T[], value: string | string[] | undefined): T[] => {
  const chosen = new Set(list(value))
  return options.filter((option) => chosen.has(option))
}
const stepOf = <T extends number>(steps: readonly T[], value: string | string[] | undefined): T | null =>
  steps.find((step) => String(step) === first(value)) ?? null

/** Anything the page did not write itself counts as «not chosen». */
export function parseCommitteeQuery(searchParams: SearchParams): CommitteeQuery {
  const gmin = stepOf(COMMITTEE_GRADES, searchParams.gmin)
  const gmax = stepOf(COMMITTEE_GRADES, searchParams.gmax)
  const reversed = gmin !== null && gmax !== null && gmin > gmax
  const school = first(searchParams.school)?.toLowerCase()
  return {
    q: tidySearch(first(searchParams.q) ?? ''),
    directions: chosenOf(categoryKeys, searchParams.dir),
    skills: tidyTerms(list(searchParams.skill)),
    topics: tidyTerms(list(searchParams.topic)),
    achievements: chosenOf(ACHIEVEMENTS, searchParams.ach),
    hours: stepOf(HOURS_STEPS, searchParams.hours),
    gradeMin: reversed ? gmax : gmin,
    gradeMax: reversed ? gmin : gmax,
    school: school && UUID.test(school) ? school : null,
    page: parsePage(first(searchParams.page)),
  }
}

/** The address of these filters; defaults are left out, and a list repeats its name. */
export function serializeCommitteeQuery(query: CommitteeQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  for (const direction of query.directions) params.append('dir', direction)
  for (const skill of query.skills) params.append('skill', skill)
  for (const topic of query.topics) params.append('topic', topic)
  for (const kind of query.achievements) params.append('ach', kind)
  if (query.hours !== null) params.set('hours', String(query.hours))
  if (query.gradeMin !== null) params.set('gmin', String(query.gradeMin))
  if (query.gradeMax !== null) params.set('gmax', String(query.gradeMax))
  if (query.school) params.set('school', query.school)
  if (query.page > 1) params.set('page', String(query.page))
  return params
}

export function committeeHref(query: CommitteeQuery): string {
  const params = serializeCommitteeQuery(query).toString()
  return params ? `/committee?${params}` : '/committee'
}

/** The same filters as the page will read them from the address: «Показать {n}» counts what the page is going to show. */
export function normalizeCommitteeQuery(query: CommitteeQuery): CommitteeQuery {
  const params = serializeCommitteeQuery(query)
  return parseCommitteeQuery(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])))
}

/** «Фильтры {n}»: the groups in which something is chosen. The search is visible on its own. */
export const countFilters = (query: CommitteeQuery): number =>
  [
    query.directions.length > 0,
    query.skills.length > 0,
    query.topics.length > 0,
    query.achievements.length > 0,
    query.hours !== null,
    query.gradeMin !== null || query.gradeMax !== null,
    query.school !== null,
  ].filter(Boolean).length

// The question -----------------------------------------------------------------------------------------------------

/** What a key is called, in every language */
type Names<Key extends string> = Readonly<Record<Key, readonly string[]>>
type SearchArgs = Database['public']['Functions']['committee_search']['Args']

/**
 * The arguments of `committee_search` without the page. What is not chosen is left out: an empty list finds nobody.
 *
 * `p_topics` meets interests, which are keys, tags, which are words that a student has typed, and the subject of a work,
 * which is a key again. So a direction is asked for as its key and by its name in every language, and so is a typed topic
 * that is the name of a direction or of a subject.
 */
export function toRpcArgs(
  query: CommitteeQuery,
  directions: Names<Category>,
  subjects: Partial<Names<WorkSubject>> = {},
): Omit<SearchArgs, 'p_limit' | 'p_offset'> {
  const wordsOf = ([key, names]: [string, readonly string[]]) => [
    key,
    ...names.map((name) => unhyphened(name).toLowerCase().trim()),
  ]
  const named = [...Object.entries(directions), ...Object.entries(subjects)].map(wordsOf)
  const topics = [
    ...new Set([
      ...query.directions.flatMap((key) => wordsOf([key, directions[key]])),
      ...query.topics.flatMap((topic) => [topic, ...named.filter((words) => words.includes(topic)).flat()]),
    ]),
  ]
  return {
    ...(isSearchable(query.q) && { p_query: query.q }),
    ...(query.skills.length > 0 && { p_skills: query.skills }),
    ...(topics.length > 0 && { p_topics: topics }),
    ...(query.achievements.length > 0 && { p_certificate_kinds: query.achievements }),
    ...(query.hours !== null && { p_min_hours: query.hours }),
    ...(query.gradeMin !== null && { p_grade_min: query.gradeMin }),
    ...(query.gradeMax !== null && { p_grade_max: query.gradeMax }),
    ...(query.school !== null && { p_school_id: query.school }),
  }
}
