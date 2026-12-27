// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Staff, Waiting, WaitingList } from '@/features/jobs/duty'
import { buildNudges, type NudgeFacts } from '@/features/jobs/nudges'

const now = new Date('2026-12-27T04:00:00Z') // 09:00 in Almaty
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()

const staff: Staff[] = [
  { id: 'aigul', schoolId: 'binom', isDeputy: false },
  { id: 'daniyar', schoolId: 'binom', isDeputy: false },
  { id: 'deputy', schoolId: 'binom', isDeputy: true },
  { id: 'other-deputy', schoolId: 'lyceum', isDeputy: true },
]
const none: NudgeFacts = { staff, works: [], lists: [], proposals: [], newcomers: [], consents: [] }
const waiting = (askedId: string | null, days: number, schoolId = 'binom'): Waiting => ({
  schoolId,
  askedId,
  since: daysAgo(days),
})
const list = (id: string, askedId: string | null, days: number): WaitingList => ({
  ...waiting(askedId, days),
  id,
  title: `Action ${id}`,
})
/** `kind user payload`, the short form of what is written */
const told = (facts: Partial<NudgeFacts>) =>
  buildNudges({ ...none, ...facts }, now).map(({ kind, userId, payload }) => [kind, userId, payload])

describe('works that wait for a review', () => {
  it('reach the chosen reviewer after three days, not before', () => {
    expect(told({ works: [waiting('aigul', 2.9), waiting('aigul', 3)] })).toEqual([])
    expect(told({ works: [waiting('aigul', 3.1), waiting('aigul', 5), waiting('daniyar', 1)] })).toEqual([
      ['review.overdue', 'aigul', { count: 2, days: 3 }],
    ])
  })

  it('reach the deputies too after seven days', () => {
    expect(told({ works: [waiting('aigul', 7.1), waiting('aigul', 4)] })).toEqual([
      ['review.overdue', 'aigul', { count: 2, days: 3 }],
      ['review.overdue', 'deputy', { count: 1, days: 7 }],
    ])
  })

  it('reach the deputies when nobody was chosen or the reviewer is no staff of the school any more', () => {
    const works = [waiting(null, 4), waiting('left', 4), waiting('aigul', 4, 'lyceum')]
    expect(told({ works })).toEqual([
      ['review.overdue', 'deputy', { count: 2, days: 3 }],
      ['review.overdue', 'other-deputy', { count: 1, days: 3 }],
    ])
  })
})

describe('lists that wait for a confirmation', () => {
  it('reach the curator a day after the end and name the action that ended first', () => {
    expect(told({ lists: [list('new', 'aigul', 0.9)] })).toEqual([])
    expect(told({ lists: [list('b', 'aigul', 1.5), list('a', 'aigul', 3.5)] })).toEqual([
      ['confirm.pending', 'aigul', { initiative_id: 'a', title: 'Action a', days: 3 }],
    ])
  })

  it('reach the deputies too after a week, one row each', () => {
    expect(told({ lists: [list('a', 'aigul', 8), list('b', null, 2)] })).toEqual([
      ['confirm.pending', 'aigul', { initiative_id: 'a', title: 'Action a', days: 8 }],
      ['confirm.pending', 'deputy', { initiative_id: 'a', title: 'Action a', days: 8 }],
    ])
  })
})

describe('proposals, new students and consents', () => {
  it('reach the curator the student asked for, or the deputies', () => {
    const proposals = [waiting('aigul', 30), waiting(null, 4), waiting('left', 4), waiting('aigul', 1)]
    expect(told({ proposals })).toEqual([
      ['proposal.pending', 'aigul', { count: 1 }],
      ['proposal.pending', 'deputy', { count: 2 }],
    ])
  })

  it('are counted for the deputies of their own school', () => {
    const facts = { newcomers: ['binom', 'lyceum', 'binom', 'empty'], consents: ['binom'] }
    expect(told(facts)).toEqual([
      ['membership.requested', 'deputy', { count: 2 }],
      ['membership.requested', 'other-deputy', { count: 1 }],
      ['consent.requested', 'deputy', { count: 1 }],
    ])
  })
})

it('writes one row for each person and kind, with the link of its screen', () => {
  const nudges = buildNudges(
    {
      staff,
      works: [waiting(null, 4), waiting(null, 9)],
      lists: [list('a', 'deputy', 9), list('b', null, 9)],
      proposals: [waiting('deputy', 9)],
      newcomers: ['binom'],
      consents: ['binom'],
    },
    now,
  )
  expect(nudges.map(({ userId, link }) => [userId, link])).toEqual([
    ['deputy', '/teacher/reviews'],
    ['deputy', '/teacher/initiatives/a'],
    ['deputy', '/teacher/initiatives?seg=pending'],
    ['deputy', '/teacher/school?view=students'],
    ['deputy', '/teacher/school?view=students'],
  ])
})
