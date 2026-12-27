// Rows the school hub and the admin pages show. Dates arrive formatted from the server (docs/02 §8.4).
import type { StatusValue } from '@/components/ui/status-pill'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import type { AppError } from '@/lib/errors'
import type { ConsentMethod, GrantScope } from './schemas'

/** A refused form: the topmost wrong field is the error itself, the other ones follow in `more`. */
export type FormError = AppError & { more?: AppError[] }

export type VerifiedVia = 'join_code' | 'campaign' | 'email_domain' | 'staff'

export type TeacherRow = {
  id: string
  /** Legal name; the display name when the person has none yet */
  name: string
  displayName: string
  preset: string | null
  staffTitle: string | null
  subjects: string[]
  status: StatusValue<'teacher_status'>
  isSchoolAdmin: boolean
  deputyRequested: boolean
  /** The day of the last status change; for a pending teacher, how long they wait */
  since: string
  /** Admin queues only: they cover every school */
  school?: string
}

export type StudentRow = {
  id: string
  name: string
  displayName: string
  preset: string | null
  grade: number | null
  joined: string
  via: VerifiedVia | null
  /** The day somebody answered «Не наш ученик» */
  declined: string | null
  consent: { method: ConsentMethod | 'parent_online'; date: string } | null
}
export type StudentPage = { rows: StudentRow[]; more: boolean }

export type GrantRow = {
  id: string
  student: string
  scope: GrantScope
  /** Title of the action or campaign; null for the whole school */
  target: string | null
  until: string | null
  grantedBy: string | null
}

/** Loaded when a student's sheet opens, so a parent's contact is never part of a list (docs/01 §8.3). */
export type StudentDetails = {
  recordedBy: string | null
  guardianName: string | null
  guardianContact: string | null
  grants: GrantRow[]
  /** «Грамоты», the revoked ones too (P7-S6) */
  certificates: StaffCertificate[]
}

/** `until` = the suggested end as a `datetime-local` value in Almaty time, or '' */
export type GrantTargetOption = { id: string; title: string; until: string }
export type GrantOptions = {
  students: { id: string; name: string; grade: number | null }[]
  schoolUntil: string
  initiatives: GrantTargetOption[]
  campaigns: GrantTargetOption[]
}

/** A school as the admin edits it: every text as a string, so the form can show it. */
export type SchoolRow = {
  id: string
  slug: string
  name: string
  nameRu: string
  nameKk: string
  nameEn: string
  city: string
  emailDomains: string[]
  requireGuardianConsent: boolean
  isActive: boolean
}
