import { describe, expect, it } from 'vitest'
import { isCurator, pickPrimary, roundOf, waitingDays } from '@/features/reviews/inbox'
import type { InboxSection, InboxSectionKey } from '@/features/reviews/types'

const section = (key: InboxSectionKey, ...hrefs: (string | null)[]): InboxSection => ({
  key,
  count: hrefs.length,
  longest: null,
  rows: hrefs.map((href, i) => ({ id: `${key}-${i}`, title: 'x', meta: '', href, round: null })),
  allHref: null,
})

describe('the one ink action of the inbox', () => {
  const works = section('reviews', '/teacher/reviews/oldest', '/teacher/reviews/newer')
  const lists = section('confirm', '/teacher/initiatives/oldest', '/teacher/initiatives/newer')

  it('is the oldest work, else the oldest list, else a new action', () => {
    expect(pickPrimary({ sections: [works, lists] })).toEqual({ kind: 'review', href: '/teacher/reviews/oldest' })
    expect(pickPrimary({ sections: [lists, works] })).toEqual({ kind: 'review', href: '/teacher/reviews/oldest' })
    expect(pickPrimary({ sections: [lists] })).toEqual({ kind: 'confirm', href: '/teacher/initiatives/oldest' })
    expect(pickPrimary({ sections: [] })).toEqual({ kind: 'create', href: '/teacher/initiatives/new' })
  })

  it('is a new action when only something else waits, or a section has come without rows', () => {
    const others = [
      section('proposals', '/a'),
      section('today', '/b'),
      section('students', null),
      section('reports', '/c'),
    ]
    expect(pickPrimary({ sections: others }).kind).toBe('create')
    expect(pickPrimary({ sections: [section('reviews'), section('confirm')] }).kind).toBe('create')
    expect(pickPrimary({ sections: [section('reviews'), lists] }).kind).toBe('confirm')
  })
})

describe('waitingDays', () => {
  const now = new Date('2026-12-22T05:00:00Z') // 10:00 in Almaty
  it.each([
    ['a moment ago', '2026-12-22T04:59:59.123456+00:00', 0],
    ['at midnight in Almaty', '2026-12-21T19:00:00Z', 0],
    ['a second before midnight', '2026-12-21T18:59:59Z', 1],
    ['two days ago, later in the day', '2026-12-20T12:00:00Z', 2],
    ['over the New Year', '2025-12-31T12:00:00Z', 356],
  ])('counts the days in Almaty: %s', (_, since, days) => {
    expect(waitingDays(since, now)).toBe(days)
  })

  it('is never below none, when the clock of the database is ahead', () => {
    expect(waitingDays('2026-12-22T19:00:01Z', now)).toBe(0)
  })
})

it('counts the first round as 1', () => {
  expect([0, 1, 3].map(roundOf)).toEqual([1, 2, 4])
})

describe('isCurator, as private.can_curate_initiative', () => {
  const viewer = { id: 'me', isStaff: true, isSchoolAdmin: false, isAdmin: false }
  const action = (created_by: string | null, approved_by: string | null) => ({ created_by, approved_by })

  it('is who has created or approved the action', () => {
    expect(isCurator(action('me', null), viewer)).toBe(true)
    expect(isCurator(action('student', 'me'), viewer)).toBe(true)
  })
  it('is no other teacher, and nobody at all when both have left', () => {
    expect(isCurator(action('student', 'colleague'), viewer)).toBe(false)
    expect(isCurator(action(null, null), viewer)).toBe(false)
  })
  it('is always the school_admin and the admin', () => {
    expect(isCurator(action('student', 'colleague'), { ...viewer, isSchoolAdmin: true })).toBe(true)
    expect(isCurator(action(null, null), { ...viewer, isStaff: false, isAdmin: true })).toBe(true)
  })
  it('is no student who has proposed the action, and no teacher whose right was taken back', () => {
    expect(isCurator(action('me', 'colleague'), { ...viewer, isStaff: false })).toBe(false)
  })
})
