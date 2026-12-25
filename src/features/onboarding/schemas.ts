// Onboarding input, one shape per role (P2-S8–S10). complete_onboarding re-checks all of it.
import { z } from 'zod'
import { categoryKeys } from '@/config/categories'
import { bannedWords } from '@/config/pseudonym'
import { subjects } from '@/config/subjects'
import { InviteCode } from '@/features/auth/schemas'

const tidy = (v: string) => v.trim().replace(/\s+/g, ' ')
const text = (max: number) => z.string().transform(tidy).pipe(z.string().min(1).max(max))
/** An empty field means "not given". */
const optionalText = (max: number) =>
  z
    .string()
    .transform((v) => tidy(v) || undefined)
    .pipe(z.string().max(max).optional())
    .optional()

const person = { firstName: text(60), lastName: text(60), consent: z.literal(true) }

export const OnboardingInput = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('student'),
    ...person,
    schoolId: z.uuid(),
    grade: z.number().int().min(5).max(11),
    // Loose on purpose: a wrong code only leaves membership unconfirmed (docs/02 §7.3 step 2).
    joinCode: z
      .string()
      .transform((v) => v.replace(/\s+/g, '').toUpperCase() || undefined)
      .pipe(z.string().max(20).optional())
      .optional(),
  }),
  z.object({
    role: z.literal('teacher'),
    ...person,
    patronymic: optionalText(60),
    displayName: text(60),
    schoolId: z.uuid(),
    subjects: z.array(z.enum(subjects)).max(subjects.length),
    deputy: z.boolean(),
  }),
  z.object({
    role: z.literal('committee'),
    ...person,
    inviteCode: InviteCode,
    position: optionalText(120),
  }),
])
export type OnboardingInput = z.infer<typeof OnboardingInput>

export const Interests = z
  .array(z.enum(categoryKeys))
  .transform((v) => [...new Set(v)])
  .pipe(z.array(z.enum(categoryKeys)).max(5))

const words = (v: string) =>
  v
    .toLowerCase()
    .split(/[^\p{L}\p{M}]+/u)
    .filter(Boolean)

/** The error key for a pseudonym we refuse, or null (US-PRIV-01). Uniqueness is the database's to check. */
export function pseudonymProblem(raw: string, person: { firstName: string; lastName: string }): string | null {
  const value = raw.trim()
  if (!/^[\p{L}\p{M}\p{N} ._-]{3,20}$/u.test(value)) return 'privacy.pseudonymRules'
  const used = words(value)
  if (used.some((w) => bannedWords.has(w))) return 'errors.pseudonym_banned'
  const real = new Set([...words(person.firstName), ...words(person.lastName)])
  return used.some((w) => real.has(w)) ? 'errors.pseudonym_real_name' : null
}
