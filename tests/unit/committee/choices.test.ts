import { describe, expect, it } from 'vitest'
import {
  activeChoices,
  gradesOf,
  isFiltered,
  isQuickOn,
  nothingTyped,
  toggled,
  toggleGrade,
  toggleQuick,
  withoutFilters,
  withTyped,
  type Grade,
} from '@/features/committee/choices'
import { committeeHref, countFilters, emptyCommitteeQuery } from '@/features/committee/filters'
import type { CommitteeQuery } from '@/features/committee/types'

// What the chips and the sheet of /committee do (docs/02 §7.21, P5-S9).
const query = (change: Partial<CommitteeQuery> = {}): CommitteeQuery => ({ ...emptyCommitteeQuery, ...change })
const SCHOOL = '00000000-0000-4000-a000-000000000001'

describe('grades are a row without gaps', () => {
  const tap = (...grades: Grade[]) => {
    const { gradeMin, gradeMax } = grades.reduce(toggleGrade, query({ page: 4 }))
    return [gradeMin, gradeMax]
  }
  it.each([
    [[9], [9, 9]],
    [
      [9, 9],
      [null, null],
    ],
    [
      [9, 11],
      [9, 11],
    ], // the one in between belongs to it: an address holds two ends
    [
      [11, 9],
      [9, 11],
    ],
    [
      [9, 11, 9],
      [10, 11],
    ],
    [
      [9, 11, 11],
      [9, 10],
    ],
    [
      [9, 11, 10],
      [10, 10],
    ], // a tap in the middle says «only this one»
    [
      [10, 11],
      [10, 11],
    ],
  ] satisfies [Grade[], (Grade | null)[]][])('%j gives %j', (taps, range) => expect(tap(...taps)).toEqual(range))

  it('an address with one end reaches to the other end of the school', () => {
    expect(gradesOf(query({ gradeMin: 10 }))).toEqual({ from: 10, to: 11 })
    expect(gradesOf(query({ gradeMax: 10 }))).toEqual({ from: 9, to: 10 })
    expect(gradesOf(query())).toBeNull()
  })

  it('begins at the first page', () => expect(toggleGrade(query({ page: 3 }), 9).page).toBe(1))
})

describe('the quick chips', () => {
  it('each is one filter of the sheet, on and off', () => {
    for (const quick of ['ecology', 'senior', 'defended'] as const) {
      const on = toggleQuick(query({ page: 2 }), quick)
      expect([isQuickOn(query(), quick), isQuickOn(on, quick), countFilters(on), on.page]).toEqual([false, true, 1, 1])
      expect(toggleQuick(on, quick)).toEqual(query())
    }
  })

  it('«10–11 классы» is lit however the range came about, and replaces another one', () => {
    expect(isQuickOn(query({ gradeMin: 10 }), 'senior')).toBe(true)
    expect(isQuickOn(query({ gradeMin: 9, gradeMax: 11 }), 'senior')).toBe(false)
    expect(toggleQuick(query({ gradeMin: 9, gradeMax: 9 }), 'senior')).toMatchObject({ gradeMin: 10, gradeMax: 11 })
  })

  it('leave the other choices alone', () => {
    const chosen = query({ directions: ['sport'], achievements: ['award'] })
    expect(toggleQuick(chosen, 'ecology').directions).toEqual(['sport', 'ecology'])
    expect(toggleQuick(chosen, 'defended').achievements).toEqual(['award', 'project_defense'])
  })
})

describe('activeChoices', () => {
  const full = query({
    q: 'вода',
    directions: ['ecology', 'sport'],
    skills: ['Python'],
    topics: ['воздух'],
    achievements: ['project_defense', 'award'],
    hours: 25,
    gradeMin: 9,
    gradeMax: 10,
    school: SCHOOL,
    page: 3,
  })

  it('has one chip for everything that has no quick one', () => {
    expect(activeChoices(full).map(({ key }) => key)).toEqual([
      'dir:sport',
      'skill:Python',
      'topic:воздух',
      'ach:award',
      'hours',
      'grade',
      'school',
    ])
    expect(activeChoices(query({ gradeMin: 10, gradeMax: 11, directions: ['ecology'] }))).toEqual([])
  })

  it('each takes off just itself and begins at the first page; the search stays', () => {
    const keys = activeChoices(full).map(({ key }) => key)
    for (const { key, without } of activeChoices(full)) {
      expect(activeChoices(without).map((left) => left.key)).toEqual(keys.filter((other) => other !== key))
      expect(without).toMatchObject({ q: 'вода', page: 1 })
    }
  })
})

describe('the rest', () => {
  it('toggled adds at the end and takes off', () => {
    expect(toggled(['a', 'b'], 'c')).toEqual(['a', 'b', 'c'])
    expect(toggled(['a', 'b'], 'a')).toEqual(['b'])
  })

  it('«Сбросить» keeps what is typed in the search', () => {
    expect(withoutFilters(query({ q: 'вода', hours: 10, page: 2 }))).toEqual(query({ q: 'вода' }))
  })

  it('knows a list that is narrowed: a single letter is no search', () => {
    expect([query(), query({ q: 'а' }), query({ page: 2 })].map(isFiltered)).toEqual([false, false, false])
    expect([query({ q: 'ар' }), query({ hours: 10 })].map(isFiltered)).toEqual([true, true])
  })

  it('counts a skill and a topic that are written and not added yet, once and without spaces around them', () => {
    const chosen = query({ skills: ['python'] })
    expect(withTyped(chosen, nothingTyped)).toEqual(chosen)
    expect(withTyped(chosen, { skill: ' Python ', topic: ' вода ' })).toMatchObject({
      skills: ['python'],
      topics: ['вода'],
    })
    expect(committeeHref(withTyped(query(), { skill: 'c++', topic: '' }))).toBe('/committee?skill=c%2B%2B')
  })
})
