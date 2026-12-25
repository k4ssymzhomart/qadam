// Input of the staff and admin actions (P2 §5.5). The RPCs re-check every rule; nothing here grants a right.
import { z } from 'zod'
import { isPublicMailDomain } from '@/features/auth/email'

const tidy = (v: string) => v.trim().replace(/\s+/g, ' ')
const text = (min: number, max: number) => z.string().transform(tidy).pipe(z.string().min(min).max(max))
/** An empty field means "not given". */
const optionalText = (max: number) =>
  z
    .string()
    .transform((v) => tidy(v) || undefined)
    .pipe(z.string().max(max).optional())
    .optional()

const userId = z.uuid()
/** Only an admin's choice counts: for a school_admin the action uses their own school. */
const schoolId = z.uuid().optional()

export const UserInput = z.object({ userId })
export const SchoolScope = z.object({ schoolId })

export const TeacherDecision = z.discriminatedUnion('status', [
  z.object({ userId, status: z.literal('verified') }),
  z.object({ userId, status: z.enum(['rejected', 'revoked']), reason: text(3, 300) }),
])

export const StudentDecision = z.object({ userId, verified: z.boolean() })
export const StudentGrade = z.object({ userId, grade: z.number().int().min(5).max(11) })
export const StudentSearch = z.object({
  schoolId,
  query: z.string().transform(tidy).pipe(z.string().max(80)),
  offset: z.number().int().min(0).max(100_000),
})

export const consentMethods = ['school_form', 'adult_self'] as const
export type ConsentMethod = (typeof consentMethods)[number]
export const GuardianConsent = z.discriminatedUnion('granted', [
  z.object({
    userId,
    granted: z.literal(true),
    method: z.enum(consentMethods),
    guardianName: optionalText(120),
    guardianContact: optionalText(120),
  }),
  z.object({ userId, granted: z.literal(false) }),
])

export const grantScopes = ['school', 'initiative', 'campaign'] as const
export type GrantScope = (typeof grantScopes)[number]
const grant = { userId, until: z.string(), note: optionalText(200) }
export const CoordinatorGrant = z.discriminatedUnion('scope', [
  z.object({ ...grant, scope: z.literal('school'), schoolId }),
  z.object({ ...grant, scope: z.enum(['initiative', 'campaign']), targetId: z.uuid() }),
])
export const GrantId = z.object({ grantId: z.uuid() })

export const UserRole = z.object({ userId, role: z.enum(['teacher', 'school_admin']) })

export const CommitteeInvite = z.object({
  institution: text(2, 160),
  maxUses: z.coerce.number().int().min(1).max(100),
  validDays: z.coerce.number().int().min(1).max(365),
})
export const InviteId = z.object({ inviteId: z.uuid() })

/** `binom.kz, @students.binom.kz` → ['binom.kz', 'students.binom.kz'] */
export const parseDomains = (raw: string): string[] => [
  ...new Set(
    raw
      .split(/[\s,;]+/)
      .map((d) => d.replace(/^@/, '').toLowerCase())
      .filter(Boolean),
  ),
]
const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

// In the order of the form, so the first problem is the topmost one
export const SchoolInput = z.object({
  id: z.uuid().optional(),
  nameRu: text(2, 160),
  nameKk: optionalText(160),
  nameEn: optionalText(160),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{2,40}$/),
  city: optionalText(80),
  // Everyone whose confirmed address is on these domains becomes a confirmed student: a free mail provider here would
  // let anybody in.
  emailDomains: z
    .string()
    .transform(parseDomains)
    .pipe(z.array(z.string().regex(DOMAIN)).max(10))
    .refine((domains) => !domains.some(isPublicMailDomain), { params: { key: 'admin.schools.publicDomain' } }),
  requireGuardianConsent: z.boolean(),
  isActive: z.boolean(),
})
export type SchoolField = keyof z.input<typeof SchoolInput>
