// «Пожаловаться» (P4-S20) and what the school decides about it (P5-S8). Who may report what, how often, and who decides is up
// to RLS, the trigger on `reports` and `moderate_work`.
import { z } from 'zod'
import { addErrors, errorsOf } from '@/features/works/field-errors'
import { fits, tidyLine, tidyText } from '@/features/works/text'

/** In the order of the sheet: what hurts somebody comes first */
export const REPORT_REASONS = ['personal_data', 'bullying', 'plagiarism', 'inappropriate', 'spam', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export const REPORT_DETAILS_MAX = 300

const TARGETS = ['work', 'team', 'initiative', 'hackathon'] as const
export type ReportTarget = { type: (typeof TARGETS)[number]; id: string }

/** A reason that has words: `common.report.reason.<code>` */
export const isReason = (reason: unknown): reason is ReportReason => REPORT_REASONS.some((one) => one === reason)

/** The values of the sheet as they are; `reason` is null until somebody picks one. */
export const reportSchema = z
  .object({
    targetType: z.enum(TARGETS),
    targetId: z.uuid(),
    reason: z.string().nullish(),
    details: z.string().nullish(),
  })
  .superRefine((v, ctx) =>
    addErrors(
      ctx,
      errorsOf({
        reason: !isReason(v.reason) && 'common.report.reasonMissing',
        details: tidyText(v.details ?? '').length > REPORT_DETAILS_MAX && {
          key: 'common.report.detailsMax',
          values: { n: String(REPORT_DETAILS_MAX) },
        },
      }),
    ),
  )
  .transform((v) => ({ ...v, reason: v.reason as ReportReason, details: tidyText(v.details ?? '') || null }))

// The school's queue ---------------------------------------------------------------------------------------------

export const HIDE_REASON = { min: 3, max: 300 }

/** «Скрыть». The author reads the reason inside a sentence, so it is one line. */
export const hideWorkSchema = z
  .object({ workId: z.uuid(), reason: z.string().transform(tidyLine) })
  .superRefine(({ reason }, ctx) =>
    addErrors(
      ctx,
      errorsOf({ reason: !fits(reason, HIDE_REASON.min, HIDE_REASON.max) && 'teacher.school.reasonHint' }),
    ),
  )

/** «Оставить», for everything that can be in the queue: a person too, although no screen has a button to report one. */
export const keepItemSchema = z.object({ targetType: z.enum([...TARGETS, 'profile']), targetId: z.uuid() })
