import { describe, expect, it } from 'vitest'
import { filterReviews, isNarrowed, parseReviewQueue, reviewQueueHref } from '@/features/reviews/queue-filters'
import type { ReviewQueueState, ReviewRow } from '@/features/reviews/types'
import type { SearchParams } from '@/features/works/feed-state'

const all: ReviewQueueState = { seg: 'waiting', type: null, subject: null, grade: null, round: null }
const read = (href: string) =>
  parseReviewQueue(Object.fromEntries(new URLSearchParams(href.split('?')[1] ?? '').entries()))

describe('the address of the queue', () => {
  it('leaves out what nobody has chosen', () => {
    expect(parseReviewQueue({})).toEqual(all)
    expect(reviewQueueHref(all)).toBe('/teacher/reviews')
  })

  it('holds the segment and every filter, and comes back the same', () => {
    const state: ReviewQueueState = { seg: 'done', type: 'research', subject: 'biology', grade: 10, round: 3 }
    expect(reviewQueueHref(state)).toBe('/teacher/reviews?seg=done&type=research&subject=biology&grade=10&round=3')
    expect(read(reviewQueueHref(state))).toEqual(state)
    // A subject that somebody has once written in their own words
    const old: ReviewQueueState = { ...all, seg: 'mine', subject: 'Робототехника & ИИ' }
    expect(read(reviewQueueHref(old))).toEqual(old)
  })

  it.each<SearchParams>([
    { seg: 'all' },
    { type: 'poem' },
    { subject: ' ' },
    { subject: 'я'.repeat(61) }, // the column takes 60
    { grade: '12' },
    { grade: '4' },
    { grade: '9.0' },
    { grade: '1e1' },
    { round: '0' },
    { round: '4' },
    { round: '3+' },
    { seg: undefined, type: '', constructor: 'x' },
  ])('counts %j, written by hand, as not chosen', (searchParams) => {
    expect(parseReviewQueue(searchParams)).toEqual(all)
  })

  it('takes the first of two values', () => {
    expect(parseReviewQueue({ seg: ['mine', 'done'], grade: ['9', '10'] })).toEqual({ ...all, seg: 'mine', grade: 9 })
  })
})

describe('filterReviews', () => {
  const row = (key: string, change: Partial<ReviewRow>): ReviewRow => ({
    key,
    id: key,
    title: key,
    type: 'project',
    subject: 'biology',
    subjectLabel: 'Биология',
    who: 'Жанов Ербол · 10 класс',
    authorGrade: 10,
    round: 1,
    status: 'submitted',
    decision: null,
    when: 'ждёт 2 дня',
    ...change,
  })
  const rows = [
    row('a', {}),
    row('b', { type: 'research', round: 2 }),
    row('c', { subject: 'Робототехника', authorGrade: 9, round: 3 }),
    row('d', { subject: null, authorGrade: null, round: 5 }),
  ]
  const shown = (filters: Partial<ReviewQueueState>) =>
    filterReviews(rows, { ...all, ...filters })
      .map(({ key }) => key)
      .join('')

  it('keeps the order and everything that is not filtered', () => {
    expect(shown({})).toBe('abcd')
    expect(shown({ seg: 'done' })).toBe('abcd') // a segment is another list, not a filter
  })
  it('narrows by the type, the subject as it is stored, and the grade of the author', () => {
    expect(shown({ type: 'research' })).toBe('b')
    expect(shown({ subject: 'biology' })).toBe('ab')
    expect(shown({ subject: 'Робототехника' })).toBe('c')
    expect(shown({ grade: 10 })).toBe('ab')
  })
  it('reads round 3 as «3+»', () => {
    expect([shown({ round: 1 }), shown({ round: 2 }), shown({ round: 3 })]).toEqual(['a', 'b', 'cd'])
  })
  it('wants all of the filters at once', () => {
    expect(shown({ type: 'project', subject: 'biology', grade: 10, round: 1 })).toBe('a')
    expect(shown({ type: 'project', round: 2 })).toBe('')
  })
  it('says whether an empty list is empty because of the filters', () => {
    expect(isNarrowed({ ...all, seg: 'done' })).toBe(false)
    for (const filter of [{ type: 'project' }, { subject: 'art' }, { grade: 5 }, { round: 1 }] as const)
      expect(isNarrowed({ ...all, ...filter })).toBe(true)
  })
})
