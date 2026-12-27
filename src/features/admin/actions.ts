'use server'
// What school staff and the admin decide (P2 §5.4–§5.5, ROLE3, ROLE5). One RPC per action checks the caller again and
// writes the audit log; the checks here only save a round trip. A school_admin's school always comes from their own
// profile, never from the browser.
import { refresh } from 'next/cache'
import { after } from 'next/server'
import { getLocale } from 'next-intl/server'
import type { z } from 'zod'
import { bucket } from '@/features/analytics/buckets'
import { track } from '@/features/analytics/track'
import { getStudentCertificates } from '@/features/certificates/awards'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import type { Locale } from '@/i18n/locales'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { parseAlmatyLocal } from '@/lib/dates'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { findStudents, getStudentDetails } from './queries'
import * as S from './schemas'
import type { FormError, StudentDetails, StudentPage } from './types'

const staff = (v: Viewer) => v.isStaff || v.isAdmin
const manager = (v: Viewer) => v.isSchoolAdmin || v.isAdmin
const admin = (v: Viewer) => v.isAdmin

const refuse = (key: string, field?: string) => ({ ok: false as const, error: { key, field } satisfies AppError })
/** Every wrong field once, so a form can mark all of them; a rule with copy of its own names the key in `params`. */
const invalid = (error: z.ZodError): { ok: false; error: FormError } => {
  const problems = new Map<string | undefined, AppError>()
  for (const issue of error.issues) {
    const field = issue.path[0]?.toString()
    const own = issue.code === 'custom' && typeof issue.params?.key === 'string' ? issue.params.key : undefined
    if (!problems.has(field)) problems.set(field, { key: own ?? 'errors.invalid_input', field })
  }
  const [first, ...more] = problems.values()
  return { ok: false, error: { ...first!, ...(more.length > 0 && { more }) } }
}
const failed = (scope: string, error: { code: string; message: string }) => {
  console.error({ scope: `admin.${scope}`, code: error.code })
  return { ok: false as const, error: dbError(error) }
}
/** The page behind the sheet shows the new state; `notify` = the RPC wrote a notification. */
const done = ({ notify = false } = {}): ActionResult => {
  if (notify) after(flushTelegram)
  refresh()
  return { ok: true, data: undefined }
}

async function open<T extends z.ZodType>(schema: T, input: unknown, allowed: (v: Viewer) => boolean) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: invalid(parsed.error) }
  const viewer = await requireViewer()
  if (!allowed(viewer)) return { stop: refuse('errors.forbidden') }
  return { v: parsed.data, viewer, supabase: await createClient() }
}
const schoolOf = (viewer: Viewer, chosen: string | undefined) => (viewer.isAdmin ? chosen : viewer.schoolId)

// Teachers ---------------------------------------------------------------------------------------------------

const WAIT_HOURS = [0, 1, 4, 24, 72, 168]

export async function setTeacherStatus(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.TeacherDecision, input, manager)
  if (stop) return stop
  const { data: before } = await supabase
    .from('profiles')
    .select('school_id, teacher_status, teacher_status_changed_at, created_at')
    .eq('id', v.userId)
    .maybeSingle()
  const { error } = await supabase.rpc('set_teacher_status', {
    p_user_id: v.userId,
    p_status: v.status,
    ...(v.status !== 'verified' && { p_reason: v.reason }),
  })
  if (error) return failed('teacher', error)
  if (before?.teacher_status === 'pending') {
    const waited = Date.now() - Date.parse(before.teacher_status_changed_at ?? before.created_at)
    await track(
      'teacher_verified',
      {
        decision: v.status === 'verified' ? 'approved' : 'rejected',
        wait_hours_bucket: bucket(waited / 3_600_000, WAIT_HOURS),
      },
      { userId: v.userId, role: 'teacher', schoolId: before.school_id },
    )
  }
  return done({ notify: true })
}

/** `teacher` for a requesting teacher declines the request; for a school_admin it takes the rights back. */
export async function setUserRole(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.UserRole, input, admin)
  if (stop) return stop
  const { error } = await supabase.rpc('set_user_role', { p_user_id: v.userId, p_role: v.role })
  if (error?.message === 'role_change_not_supported') {
    refresh() // the buttons are from an older page: somebody has decided since
    return refuse('admin.alreadyDecided')
  }
  return error ? failed('role', error) : done({ notify: true })
}

/** «Назначить завучем»: only a confirmed teacher can be promoted, so a pending one is confirmed first. */
export async function approveDeputy(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.UserInput, input, admin)
  if (stop) return stop
  const { data: teacher } = await supabase.from('profiles').select('teacher_status').eq('id', v.userId).maybeSingle()
  if (teacher?.teacher_status === 'pending') {
    const confirmed = await setTeacherStatus({ userId: v.userId, status: 'verified' })
    if (!confirmed.ok) return confirmed
  }
  return setUserRole({ userId: v.userId, role: 'school_admin' })
}

// Students ---------------------------------------------------------------------------------------------------

export async function searchStudents(input: unknown): Promise<ActionResult<StudentPage>> {
  const { stop, v, viewer } = await open(S.StudentSearch, input, manager)
  if (stop) return stop
  const school = schoolOf(viewer, v.schoolId)
  if (!school) return refuse('errors.school_required')
  return { ok: true, data: await findStudents(school, v.query, v.offset) }
}

export async function openStudent(input: unknown): Promise<ActionResult<StudentDetails>> {
  const { stop, v, viewer } = await open(S.UserInput, input, manager)
  if (stop) return stop
  const locale = (await getLocale()) as Locale
  const [details, certificates] = await Promise.all([
    getStudentDetails(v.userId),
    getStudentCertificates(viewer, v.userId, locale),
  ])
  return details ? { ok: true, data: { ...details, certificates } } : refuse('errors.forbidden')
}

/** «Не наш ученик» is `verified: false` too; that student gets no notification (P2 §8 N9). */
export async function verifyStudent(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.StudentDecision, input, staff)
  if (stop) return stop
  const { data: before } = await supabase
    .from('profiles')
    .select('school_id, grade, school_verified_at')
    .eq('id', v.userId)
    .maybeSingle()
  const { error } = await supabase.rpc('verify_student_membership', { p_user_id: v.userId, p_verified: v.verified })
  if (error) return failed('student', error)
  if (v.verified && before && !before.school_verified_at)
    await track(
      'school_verified',
      { method: 'staff' },
      { userId: v.userId, role: 'student', schoolId: before.school_id, grade: before.grade },
    )
  return done({ notify: v.verified })
}

export async function setStudentGrade(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.StudentGrade, input, staff)
  if (stop) return stop
  const { error } = await supabase.rpc('set_student_grade', { p_user_id: v.userId, p_grade: v.grade })
  return error ? failed('grade', error) : done()
}

export async function recordGuardianConsent(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.GuardianConsent, input, manager)
  if (stop) return stop
  const { error } = await supabase.rpc('record_guardian_consent', {
    p_user_id: v.userId,
    p_granted: v.granted,
    ...(v.granted && {
      p_method: v.method,
      p_guardian_name: v.guardianName,
      p_guardian_contact: v.guardianContact,
    }),
  })
  return error ? failed('consent', error) : done({ notify: true })
}

/** The code is shown once and lives only in the browser that asked for it: never logged, never in a URL. */
export async function rotateJoinCode(input: unknown): Promise<ActionResult<{ code: string }>> {
  const { stop, v, viewer, supabase } = await open(S.SchoolScope, input, manager)
  if (stop) return stop
  const school = schoolOf(viewer, v.schoolId)
  if (!school) return refuse('errors.school_required')
  const { data, error } = await supabase.rpc('rotate_school_join_code', { p_school_id: school })
  return error ? failed('join_code', error) : { ok: true, data: { code: data } }
}

// Coordinators ----------------------------------------------------------------------------------------------

const YEAR = 366 * 86_400_000

export async function grantCoordinator(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.CoordinatorGrant, input, staff)
  if (stop) return stop
  const until = parseAlmatyLocal(v.until)
  const ahead = until ? until.getTime() - Date.now() : 0
  if (!until || ahead <= 0 || ahead > YEAR) return refuse('teacher.school.untilInvalid', 'until')
  const target = v.scope === 'school' ? schoolOf(viewer, v.schoolId) : v.targetId
  if (!target) return refuse('errors.school_required')
  const { error } = await supabase.rpc('grant_coordinator', {
    p_user_id: v.userId,
    p_scope: v.scope,
    p_scope_id: target,
    p_expires_at: until.toISOString(),
    p_note: v.note,
  })
  return error ? failed('grant', error) : done({ notify: true })
}

export async function revokeCoordinator(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.GrantId, input, staff)
  if (stop) return stop
  const { error } = await supabase.rpc('revoke_coordinator', { p_grant_id: v.grantId })
  return error ? failed('revoke', error) : done()
}

// Admin -----------------------------------------------------------------------------------------------------

export async function createCommitteeInvite(input: unknown): Promise<ActionResult<{ code: string }>> {
  const { stop, v, supabase } = await open(S.CommitteeInvite, input, admin)
  if (stop) return stop
  const { data, error } = await supabase.rpc('create_committee_invite', {
    p_institution_name: v.institution,
    p_max_uses: v.maxUses,
    p_valid_days: v.validDays,
  })
  if (error) return failed('invite', error)
  refresh()
  return { ok: true, data: { code: data } }
}

export async function revokeCommitteeInvite(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.InviteId, input, admin)
  if (stop) return stop
  const { error } = await supabase.rpc('revoke_committee_invite', { p_invite_id: v.inviteId })
  return error ? failed('invite_revoke', error) : done()
}

export async function revokeCommitteeMember(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.UserInput, input, admin)
  if (stop) return stop
  const { error } = await supabase.rpc('revoke_committee_member', { p_user_id: v.userId })
  return error ? failed('member_revoke', error) : done()
}

/** RLS lets only an admin write `schools`. */
export async function upsertSchool(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.SchoolInput, input, admin)
  if (stop) return stop
  const row = {
    slug: v.slug,
    name_ru: v.nameRu,
    name_kk: v.nameKk ?? null,
    name_en: v.nameEn ?? null,
    city: v.city ?? null,
    email_domains: v.emailDomains,
    require_guardian_consent: v.requireGuardianConsent,
    is_active: v.isActive,
  }
  const schools = supabase.from('schools')
  const { data, error } = await (v.id ? schools.update(row).eq('id', v.id) : schools.insert(row))
    .select('id')
    .maybeSingle()
  if (error?.code === '23505') return refuse('admin.schools.slugTaken', 'slug')
  if (error) return failed('school', error)
  return data ? done() : refuse('errors.forbidden')
}

/** Confirms the address of a teacher or a committee member whose letter never arrived (CAP-A7). */
export async function confirmUserEmail(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer } = await open(S.UserInput, input, admin)
  if (stop) return stop
  const service = createAdminClient()
  const { error } = await service.auth.admin.updateUserById(v.userId, { email_confirm: true })
  if (error) {
    console.error({ scope: 'admin.confirm_email', code: error.code ?? 'unknown' })
    return refuse('errors.generic')
  }
  // The admin API writes no audit row of ours, so this one is explicit; losing it must not hide the confirmation
  const { error: audit } = await service.from('audit_log').insert({
    actor_id: viewer.id,
    actor_role: 'admin',
    action: 'admin.email_confirm',
    target_table: 'auth.users',
    target_id: v.userId,
  })
  if (audit) console.error({ scope: 'admin.confirm_email.audit', code: audit.code })
  return done()
}
