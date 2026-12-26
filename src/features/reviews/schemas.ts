// What a teacher sends from the review panel (P5 §5.6). The panel and the action run the same check, so a mistake has the
// same words in both places; `review_work` asks once more, and it alone knows whether the date is before the first sending.
import { z } from 'zod'
import { addErrors, errorsOf, type FieldErrors } from '@/features/works/field-errors'
import { tidyText } from '@/features/works/text'
import { almatyToday, isDay } from '@/lib/almaty'
import type { ReviewDecision } from './types'

export const REVIEW_MARKS = [1, 2, 3, 4, 5] as const
/** As much as `work_reviews.comment` keeps; the database would cut the rest without a word. */
export const REVIEW_COMMENT_MAX = 5000

/** The panel as it stands */
export type ReviewValues = {
  /** The status that the screen has shown */
  expected: 'submitted' | 'reviewed'
  decision: ReviewDecision
  grade: number | null
  comment: string | null
  /** «Защита проведена» */
  defended: boolean
  /** `YYYY-MM-DD`, or '' as an emptied field holds it */
  defendedOn: string | null
}
export type ReviewFieldErrors = FieldErrors<'grade' | 'comment' | 'defended' | 'defendedOn'>

const wrongDate = (day: string | null, today: string) => {
  // Without a date the database takes today, and a certificate would say a day that the teacher has never seen.
  if (!day || !isDay(day)) return 'teacher.review.dateRequired'
  return day > today && 'teacher.review.dateInFuture'
}

/** What is wrong, {} when nothing. Only what this decision shows counts: a date behind a switch that is off stops nobody. */
export function checkReview(v: ReviewValues, today: string): ReviewFieldErrors {
  const comment = tidyText(v.comment ?? '')
  const accepted = v.decision === 'reviewed'
  // «Отметить защиту»: the work has its mark, and the defence is all there is to save.
  const defenceOnly = accepted && v.expected === 'reviewed'
  const noMark = v.grade === null ? !defenceOnly : !REVIEW_MARKS.some((mark) => mark === v.grade)
  return errorsOf({
    grade: accepted && noMark && 'teacher.review.markRequired',
    comment:
      comment.length > REVIEW_COMMENT_MAX
        ? { key: 'common.report.detailsMax', values: { n: String(REVIEW_COMMENT_MAX) } }
        : !accepted && !comment && 'teacher.review.commentRequired',
    defended: defenceOnly && !v.defended && 'errors.invalid_input',
    defendedOn: accepted && v.defended && wrongDate(v.defendedOn, today),
  })
}

export const reviewSchema = z
  .object({
    workId: z.uuid(),
    expected: z.enum(['submitted', 'reviewed']),
    /** `submitted_at` of the work, letter by letter as the page got it (G3) */
    version: z.iso.datetime({ offset: true }),
    decision: z.enum(['reviewed', 'needs_revision']),
    grade: z.number().nullable().default(null),
    comment: z.string().nullable().default(null),
    defended: z.boolean(),
    defendedOn: z.string().nullable().default(null),
  })
  .superRefine((v, ctx) => addErrors(ctx, checkReview(v, almatyToday())))
  .transform((v) => {
    const accepted = v.decision === 'reviewed'
    const defended = accepted && v.defended
    return {
      ...v,
      grade: accepted ? v.grade : null,
      comment: tidyText(v.comment ?? '') || null,
      defended,
      defendedOn: defended ? v.defendedOn : null,
    }
  })
