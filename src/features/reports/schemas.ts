// «Пожаловаться» (P4-S20). Who may report what, and how often, is decided by RLS and the trigger on `reports`.
import { z } from 'zod'
import { addErrors, errorsOf } from '@/features/works/field-errors'
import { tidyText } from '@/features/works/text'

/** In the order of the sheet: what hurts somebody comes first */
export const REPORT_REASONS = ['personal_data', 'bullying', 'plagiarism', 'inappropriate', 'spam', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export const REPORT_DETAILS_MAX = 300

const TARGETS = ['work', 'team', 'initiative', 'hackathon'] as const
export type ReportTarget = { type: (typeof TARGETS)[number]; id: string }

const isReason = (reason: unknown): reason is ReportReason => REPORT_REASONS.some((one) => one === reason)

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
