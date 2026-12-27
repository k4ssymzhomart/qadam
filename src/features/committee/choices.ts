// What the chips and the sheet of /committee do to the filters (docs/02 §7.21). Isomorphic and without words.
import type { Category } from '@/config/categories'
import type { CertificateKind } from '@/features/certificates/types'
import { isSearchable } from '@/features/search/state'
import { countFilters, emptyCommitteeQuery, tidyTerms } from './filters'
import { COMMITTEE_GRADES, type CommitteeQuery } from './types'

export type Grade = (typeof COMMITTEE_GRADES)[number]
type GradeRange = { from: Grade; to: Grade }

const LOWEST = COMMITTEE_GRADES[0]
const HIGHEST = COMMITTEE_GRADES[COMMITTEE_GRADES.length - 1]!

/** An address may name one end only: «from 10» reaches up to the last grade. */
export const gradesOf = ({ gradeMin, gradeMax }: CommitteeQuery): GradeRange | null =>
  gradeMin === null && gradeMax === null ? null : { from: gradeMin ?? LOWEST, to: gradeMax ?? HIGHEST }

/** Grades are a row without gaps: a tap outside of it reaches there, one on an end takes it off, one inside leaves just that. */
export function toggleGrade(query: CommitteeQuery, grade: Grade): CommitteeQuery {
  const chosen = gradesOf(query)
  const withGrades = (from: number | null, to: number | null) =>
    ({ ...query, gradeMin: from, gradeMax: to, page: 1 }) as CommitteeQuery
  if (!chosen) return withGrades(grade, grade)
  const { from, to } = chosen
  if (grade < from) return withGrades(grade, to)
  if (grade > to) return withGrades(from, grade)
  if (from === to) return withGrades(null, null)
  if (grade === from) return withGrades(from + 1, to)
  if (grade === to) return withGrades(from, to - 1)
  return withGrades(grade, grade)
}

export const toggled = <T>(chosen: readonly T[], one: T): T[] =>
  chosen.includes(one) ? chosen.filter((other) => other !== one) : [...chosen, one]

/** The chips beside «Фильтры» */
export const QUICK = ['ecology', 'senior', 'defended'] as const
export type Quick = (typeof QUICK)[number]

export function isQuickOn(query: CommitteeQuery, quick: Quick): boolean {
  if (quick === 'ecology') return query.directions.includes('ecology')
  if (quick === 'defended') return query.achievements.includes('project_defense')
  const grades = gradesOf(query)
  return grades?.from === 10 && grades.to === 11
}

export function toggleQuick(query: CommitteeQuery, quick: Quick): CommitteeQuery {
  const next = { ...query, page: 1 }
  if (quick === 'ecology') return { ...next, directions: toggled(query.directions, 'ecology') }
  if (quick === 'defended') return { ...next, achievements: toggled(query.achievements, 'project_defense') }
  return isQuickOn(query, 'senior')
    ? { ...next, gradeMin: null, gradeMax: null }
    : { ...next, gradeMin: 10, gradeMax: 11 }
}

export type Choice =
  | { kind: 'direction'; value: Category }
  | { kind: 'skill' | 'topic'; value: string }
  | { kind: 'achievement'; value: CertificateKind }
  | { kind: 'hours'; value: number }
  | ({ kind: 'grade' } & GradeRange)
  | { kind: 'school'; value: string }
export type ActiveChoice = Choice & { key: string; without: CommitteeQuery }

/** Everything that is chosen and has no quick chip: each gets a chip of its own that takes it off again. */
export function activeChoices(query: CommitteeQuery): ActiveChoice[] {
  const base = { ...query, page: 1 }
  const grades = gradesOf(query)
  return [
    ...query.directions
      .filter((value) => value !== 'ecology')
      .map((value) => ({
        kind: 'direction' as const,
        value,
        key: `dir:${value}`,
        without: { ...base, directions: toggled(query.directions, value) },
      })),
    ...query.skills.map((value) => ({
      kind: 'skill' as const,
      value,
      key: `skill:${value}`,
      without: { ...base, skills: toggled(query.skills, value) },
    })),
    ...query.topics.map((value) => ({
      kind: 'topic' as const,
      value,
      key: `topic:${value}`,
      without: { ...base, topics: toggled(query.topics, value) },
    })),
    ...query.achievements
      .filter((value) => value !== 'project_defense')
      .map((value) => ({
        kind: 'achievement' as const,
        value,
        key: `ach:${value}`,
        without: { ...base, achievements: toggled(query.achievements, value) },
      })),
    ...(query.hours !== null
      ? [{ kind: 'hours' as const, value: query.hours, key: 'hours', without: { ...base, hours: null } }]
      : []),
    ...(grades && !isQuickOn(query, 'senior')
      ? [{ kind: 'grade' as const, ...grades, key: 'grade', without: { ...base, gradeMin: null, gradeMax: null } }]
      : []),
    ...(query.school !== null
      ? [{ kind: 'school' as const, value: query.school, key: 'school', without: { ...base, school: null } }]
      : []),
  ]
}

/** «Сбросить» in the sheet and in the column: what is typed in the search stays. */
export const withoutFilters = (query: CommitteeQuery): CommitteeQuery => ({ ...emptyCommitteeQuery, q: query.q })

/** Something keeps students out of the list; a single letter does not. */
export const isFiltered = (query: CommitteeQuery): boolean => isSearchable(query.q) || countFilters(query) > 0

/** A skill and a topic that are written and not added yet */
export type Typed = { skill: string; topic: string }
export const nothingTyped: Typed = { skill: '', topic: '' }
/** They count: «Показать {n}» must not promise more students than there are going to be. */
export const withTyped = (query: CommitteeQuery, { skill, topic }: Typed): CommitteeQuery => ({
  ...query,
  skills: tidyTerms([...query.skills, skill]),
  topics: tidyTerms([...query.topics, topic]),
})
