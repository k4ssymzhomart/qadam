// The address of /teacher/reviews, `?seg=&type=&subject=&grade=&round=` (P5 §6.2.2), and what its filters keep. Isomorphic:
// the page parses, the segments and the chips write.
import { first, oneOf, type SearchParams } from '@/features/works/feed-state'
import type { WorkType } from '@/features/works/types'
import type { ReviewQueueState, ReviewRow, ReviewSegment } from './types'

export const REVIEW_SEGMENTS = ['waiting', 'mine', 'done'] as const satisfies readonly ReviewSegment[]
export const REVIEW_TYPES = ['project', 'research'] as const satisfies readonly WorkType[]
/** The last one means «3+». */
export const REVIEW_ROUNDS = [1, 2, 3] as const
const GRADES = [5, 6, 7, 8, 9, 10, 11] as const
/** `works.subject` takes as many: older works hold a subject in the student's own words. */
const SUBJECT_MAX = 60

const numberOf = <T extends number>(options: readonly T[], value: string | undefined): T | null =>
  options.find((option) => String(option) === value) ?? null

/** Anything the page did not write itself counts as «not chosen». */
export function parseReviewQueue(searchParams: SearchParams): ReviewQueueState {
  const subject = first(searchParams.subject)?.trim()
  return {
    seg: oneOf(REVIEW_SEGMENTS, first(searchParams.seg)) ?? 'waiting',
    type: oneOf(REVIEW_TYPES, first(searchParams.type)),
    subject: subject && subject.length <= SUBJECT_MAX ? subject : null,
    grade: numberOf(GRADES, first(searchParams.grade)),
    round: numberOf(REVIEW_ROUNDS, first(searchParams.round)),
  }
}

/** The address of this state; defaults are left out. */
export function reviewQueueHref({ seg, type, subject, grade, round }: ReviewQueueState): string {
  const params = new URLSearchParams()
  if (seg !== 'waiting') params.set('seg', seg)
  if (type) params.set('type', type)
  if (subject) params.set('subject', subject)
  if (grade) params.set('grade', String(grade))
  if (round) params.set('round', String(round))
  const query = params.toString()
  return query ? `/teacher/reviews?${query}` : '/teacher/reviews'
}

/** Does a filter narrow the list? An empty list then says something else than «Проверять нечего». */
export const isNarrowed = ({ type, subject, grade, round }: ReviewQueueState): boolean =>
  Boolean(type || subject || grade || round)

/** The rows of one segment, narrowed by every filter that is chosen. A team's work has the grade of who has sent it. */
export const filterReviews = (rows: readonly ReviewRow[], state: ReviewQueueState): ReviewRow[] =>
  rows.filter(
    (row) =>
      (!state.type || row.type === state.type) &&
      (!state.subject || row.subject === state.subject) &&
      (!state.grade || row.authorGrade === state.grade) &&
      (!state.round || (state.round === 3 ? row.round >= 3 : row.round === state.round)),
  )
