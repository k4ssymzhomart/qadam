// Input of the certificate actions (P7 §5.5) and the limits their forms show. Isomorphic; the RPCs check every rule again.
import { z } from 'zod'
import { fits, tidyLine, tidyText } from '@/features/works/text'
import { normalizeCertificateCode } from './code'
import type { StaffCertificate } from './staff-types'

export const AWARD_TITLE = { min: 3, max: 200 } as const
export const REASON = { min: 3, max: 500 } as const
/** Hours of one action; the stepper goes by half an hour */
export const HOURS = { max: 24, step: 0.5 } as const
export const STUDENT_QUERY = { min: 2, max: 60 } as const

const code = z.string().transform(normalizeCertificateCode).pipe(z.string())
const title = z
  .string()
  .transform(tidyLine)
  .refine((v) => fits(v, AWARD_TITLE.min, AWARD_TITLE.max), { params: { key: 'errors.title_required' } })
const reason = z
  .string()
  .transform(tidyText)
  .refine((v) => fits(v, REASON.min, REASON.max), { params: { key: 'errors.reason_required' } })
const hours = z
  .number()
  .refine((v) => v >= 0 && v <= HOURS.max && v % HOURS.step === 0, { params: { key: 'errors.invalid_hours' } })

export const CertificateCode = z.object({ code })
/** Whatever somebody has typed: what is no code is answered like an unknown one. */
export const TypedCode = z.object({ code: z.string() })
export const Award = z.object({ userId: z.uuid(), title })
export const Revocation = z.object({ code, reason })
export const Correction = z.object({ code, reason, hours: hours.optional(), title: title.optional() })
export const StudentQuery = z.object({
  q: z.string().transform(tidyLine).pipe(z.string().min(STUDENT_QUERY.min).max(STUDENT_QUERY.max)),
})

/**
 * The `hours` that «Исправить грамоту» sends, or undefined when nothing is to be changed. Hours that are sent replace the
 * booked ones too, so they are left out only when the certificate and the account both hold them already.
 */
export const hoursToSend = (
  chosen: number,
  { hours: written, bookedHours }: Pick<StaffCertificate, 'hours' | 'bookedHours'>,
): number | undefined =>
  bookedHours === null || (chosen === (written ?? 0) && chosen === bookedHours) ? undefined : chosen
