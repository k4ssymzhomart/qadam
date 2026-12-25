// Input of the attendance actions (P3 §5.7). The RPCs check the rights, the time and the limits again.
import { z } from 'zod'

const id = z.uuid()
const text = (min: number, max: number) =>
  z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(min).max(max))
const hours = z.number().min(0).max(24).multipleOf(0.5)

export const InitiativeId = z.object({ initiativeId: id })
export const SignupHours = z.object({ signupId: id, hours, reason: text(3, 300) })
/** `hours` is the corrected total, not the difference. */
export const HoursCorrection = z.object({ signupId: id, hours, note: text(3, 300) })
