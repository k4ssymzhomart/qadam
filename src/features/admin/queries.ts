// Reads for the school hub and the admin pages. RLS decides which rows come back; from `profile_private` only names
// and consent columns are ever selected, never an email, a phone or a birth year (P2 §5.3, N6).
import 'server-only'
import { getLocale } from 'next-intl/server'
import { requireViewer } from '@/lib/auth/viewer'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import type { Locale } from '@/i18n/locales'
import { formatDateWithYear, formatShortDate, formatTime, toAlmatyLocal } from '@/lib/dates'
import { searchWords } from '@/lib/search-words'
import { defaultGrantExpiry } from './grant-expiry'
import { inviteStatus } from './invites'
import type {
  GrantOptions,
  GrantRow,
  SchoolRow,
  StudentDetails,
  StudentPage,
  StudentRow,
  TeacherRow,
  VerifiedVia,
} from './types'

type Client = Awaited<ReturnType<typeof createClient>>
const context = async () => ({ supabase: await createClient(), locale: (await getLocale()) as Locale })

const PAGE = 50
/** What PostgREST returns at most in one answer (`max_rows`). */
const LIST = 1000

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}
type SchoolName = { name_ru: string; name_kk: string | null; name_en: string | null }
const schoolName = (s: SchoolName, locale: Locale) => s[`name_${locale}`] ?? s.name_ru

// Teachers ---------------------------------------------------------------------------------------------------

const teachers = (supabase: Client) =>
  supabase
    .from('profile_private')
    .select(
      `user_id, full_name, school_admin_requested_at,
       profiles!profile_private_user_id_fkey!inner(
         display_name, avatar_preset, role, staff_title, subjects, teacher_status, teacher_status_changed_at, created_at,
         schools(name_ru, name_kk, name_en))`,
    )
    .in('profiles.role', ['teacher', 'school_admin'])
    .neq('profiles.teacher_status', 'none')

type RawTeacher = NonNullable<Awaited<ReturnType<typeof teachers>>['data']>[number]

function teacherRow({ user_id, full_name, school_admin_requested_at, profiles: p }: RawTeacher, locale: Locale) {
  const changed = p.teacher_status_changed_at ?? p.created_at
  const row: TeacherRow = {
    id: user_id,
    name: full_name ?? p.display_name,
    displayName: p.display_name,
    preset: p.avatar_preset,
    staffTitle: p.staff_title,
    subjects: p.subjects,
    status: p.teacher_status as TeacherRow['status'], // 'none' is filtered out above
    isSchoolAdmin: p.role === 'school_admin',
    deputyRequested: school_admin_requested_at !== null,
    since: formatShortDate(changed, locale),
  }
  return { row, changed }
}

/** Everybody who teaches at the school; the waiting ones first, the longest wait on top. */
export async function getTeachers(schoolId: string): Promise<TeacherRow[]> {
  const { supabase, locale } = await context()
  const { data, error } = await teachers(supabase).eq('profiles.school_id', schoolId).order('full_name').limit(LIST)
  check('teachers', error)
  const all = data!.map((t) => teacherRow(t, locale))
  const waiting = all.filter((t) => t.row.status === 'pending').sort((a, b) => a.changed.localeCompare(b.changed))
  return [...waiting, ...all.filter((t) => t.row.status !== 'pending')].map((t) => t.row)
}

// Students ---------------------------------------------------------------------------------------------------

const students = (supabase: Client, schoolId: string) =>
  supabase
    .from('profile_private')
    .select(
      `user_id, full_name, guardian_consent_at, guardian_consent_method, membership_declined_at,
       profiles!profile_private_user_id_fkey!inner(display_name, avatar_preset, grade, created_at, school_verified_via)`,
      { count: 'exact' },
    )
    .eq('profiles.school_id', schoolId)
    .eq('profiles.role', 'student')
    .not('profiles.onboarded_at', 'is', null)

type RawStudent = NonNullable<Awaited<ReturnType<typeof students>>['data']>[number]

const studentRow = (s: RawStudent, locale: Locale): StudentRow => ({
  id: s.user_id,
  name: s.full_name ?? s.profiles.display_name,
  displayName: s.profiles.display_name,
  preset: s.profiles.avatar_preset,
  grade: s.profiles.grade,
  joined: formatShortDate(s.profiles.created_at, locale),
  via: s.profiles.school_verified_via as VerifiedVia | null,
  declined: s.membership_declined_at && formatShortDate(s.membership_declined_at, locale),
  consent: s.guardian_consent_at
    ? {
        method: s.guardian_consent_method as NonNullable<StudentRow['consent']>['method'],
        date: formatDateWithYear(s.guardian_consent_at, locale),
      }
    : null,
})

const waitingStudents = (supabase: Client, schoolId: string) =>
  students(supabase, schoolId).is('profiles.school_verified_at', null).is('membership_declined_at', null)
/** Whom a recorded consent helps: students of ours, old enough for the committee view (`set_committee_visibility`). */
const consentRequests = (supabase: Client, schoolId: string) =>
  students(supabase, schoolId)
    .not('consent_requested_at', 'is', null)
    .is('guardian_consent_at', null)
    .is('membership_declined_at', null)
    .gte('profiles.grade', 9)

export type StudentQueue = { rows: StudentRow[]; count: number }

/** «Ждут подтверждения» and «Просят отметить согласие», the oldest first; the count covers the ones beyond a page. */
export async function getStudentQueues(schoolId: string): Promise<{ waiting: StudentQueue; consent: StudentQueue }> {
  const { supabase, locale } = await context()
  const [waiting, consent] = await Promise.all([
    waitingStudents(supabase, schoolId).order('profiles(created_at)').limit(PAGE),
    consentRequests(supabase, schoolId).order('consent_requested_at').limit(PAGE),
  ])
  check('students', waiting.error ?? consent.error)
  const queue = ({ data, count }: { data: RawStudent[] | null; count: number | null }) => ({
    rows: (data ?? []).map((s) => studentRow(s, locale)),
    count: count ?? 0,
  })
  return { waiting: queue(waiting), consent: queue(consent) }
}

/** One page of «Все ученики»; every word must be in the name. It goes through a Server Action, never the URL (N6). */
export async function findStudents(schoolId: string, query: string, offset: number): Promise<StudentPage> {
  const { supabase, locale } = await context()
  let request = students(supabase, schoolId)
  for (const word of searchWords(query)) request = request.ilike('full_name', `%${word.replace(/[\\%_]/g, '\\$&')}%`)
  // One row more than a page tells whether another page exists
  const { data, error } = await request
    .order('full_name')
    .order('user_id')
    .range(offset, offset + PAGE)
  check('students', error)
  return { rows: data!.slice(0, PAGE).map((s) => studentRow(s, locale)), more: data!.length > PAGE }
}

export type WaitingCounts = { students: number; consent: number; teachers: number }

/** Who waits for the school: the inbox cards and the view of the hub that opens first (P2 §6). */
export async function getWaitingCounts(schoolId: string): Promise<WaitingCounts> {
  const { supabase } = await context()
  const [waiting, consent, pending] = await Promise.all([
    waitingStudents(supabase, schoolId).limit(1),
    consentRequests(supabase, schoolId).limit(1),
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', schoolId)
      .eq('role', 'teacher')
      .eq('teacher_status', 'pending'),
  ])
  check('waiting', waiting.error ?? consent.error ?? pending.error)
  return { students: waiting.count ?? 0, consent: consent.count ?? 0, teachers: pending.count ?? 0 }
}

// Coordinators ----------------------------------------------------------------------------------------------

const liveGrants = (supabase: Client) =>
  supabase
    .from('coordinator_grants')
    .select(
      `id, scope, expires_at, initiatives(title), campaigns(title),
       granter:profiles!coordinator_grants_granted_by_fkey(display_name),
       student:profiles!coordinator_grants_user_id_fkey!inner(
         display_name, profile_private!profile_private_user_id_fkey(full_name))`,
    )
    .is('revoked_at', null)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order('created_at', { ascending: false })
    .limit(LIST)

type RawGrant = NonNullable<Awaited<ReturnType<typeof liveGrants>>['data']>[number]
const grantRow = (g: RawGrant, locale: Locale): GrantRow => ({
  id: g.id,
  student: g.student.profile_private?.full_name ?? g.student.display_name,
  scope: g.scope,
  target: g.initiatives?.title ?? g.campaigns?.title ?? null,
  until: g.expires_at && `${formatDateWithYear(g.expires_at, locale)}, ${formatTime(g.expires_at, locale)}`,
  grantedBy: g.granter?.display_name ?? null,
})

/** A coordinator always belongs to the school the grant is for (grant_coordinator), so their school is the filter. */
export async function getGrants(schoolId: string): Promise<GrantRow[]> {
  const { supabase, locale } = await context()
  const { data, error } = await liveGrants(supabase).eq('student.school_id', schoolId)
  check('grants', error)
  return data!.map((g) => grantRow(g, locale))
}

/** Who can become a coordinator, and of what. */
export async function getGrantOptions(schoolId: string, now = new Date()): Promise<GrantOptions> {
  const { supabase } = await context()
  const [people, initiatives, campaigns] = await Promise.all([
    supabase
      .from('profile_private')
      .select('user_id, full_name, profiles!profile_private_user_id_fkey!inner(display_name, grade)')
      .eq('profiles.school_id', schoolId)
      .eq('profiles.role', 'student')
      .not('profiles.school_verified_at', 'is', null)
      .order('full_name')
      .limit(LIST),
    supabase
      .from('initiatives')
      .select('id, title, ends_at')
      .eq('school_id', schoolId)
      .not('status', 'in', '(cancelled,completed)')
      .order('starts_at')
      .limit(LIST),
    supabase
      .from('campaigns')
      .select('id, title, redeem_ends_at')
      .eq('school_id', schoolId)
      .in('status', ['draft', 'live'])
      .order('title')
      .limit(LIST),
  ])
  check('grant options', people.error ?? initiatives.error ?? campaigns.error)
  const local = (at: Date | null) => (at ? toAlmatyLocal(at) : '')
  return {
    students: people.data!.map((p) => ({
      id: p.user_id,
      name: p.full_name ?? p.profiles.display_name,
      grade: p.profiles.grade,
    })),
    schoolUntil: local(defaultGrantExpiry({ scope: 'school' }, now)),
    initiatives: initiatives.data!.map((i) => ({
      id: i.id,
      title: i.title,
      until: local(defaultGrantExpiry({ scope: 'initiative', endsAt: i.ends_at }, now)),
    })),
    campaigns: campaigns.data!.map((c) => ({
      id: c.id,
      title: c.title,
      until: local(defaultGrantExpiry({ scope: 'campaign', redeemEndsAt: c.redeem_ends_at }, now)),
    })),
  }
}

/** The rest of a student's sheet; null when the caller may not see the student. */
export async function getStudentDetails(userId: string): Promise<StudentDetails | null> {
  const { supabase, locale } = await context()
  const [own, grants] = await Promise.all([
    supabase
      .from('profile_private')
      .select(
        `guardian_name, guardian_contact,
         recorder:profiles!profile_private_guardian_consent_recorded_by_fkey(display_name)`,
      )
      .eq('user_id', userId)
      .maybeSingle(),
    liveGrants(supabase).eq('user_id', userId),
  ])
  check('student', own.error ?? grants.error)
  return (
    own.data && {
      recordedBy: own.data.recorder?.display_name ?? null,
      guardianName: own.data.guardian_name,
      guardianContact: own.data.guardian_contact,
      grants: grants.data!.map((g) => grantRow(g, locale)),
    }
  )
}

// Admin -----------------------------------------------------------------------------------------------------

export type AdminTotals = Record<'student' | 'teacher' | 'school_admin' | 'committee' | 'admin' | 'schools', number>

export async function getAdminTotals(): Promise<AdminTotals> {
  const { supabase } = await context()
  const roles = ['student', 'teacher', 'school_admin', 'committee', 'admin'] as const
  const count = { count: 'exact', head: true } as const
  const [schools, ...people] = await Promise.all([
    supabase.from('schools').select('id', count),
    // A new account is a student until onboarding decides, so only finished ones count
    ...roles.map((r) => supabase.from('profiles').select('id', count).eq('role', r).not('onboarded_at', 'is', null)),
  ])
  check('totals', schools.error ?? people.find((p) => p.error)?.error ?? null)
  return Object.fromEntries([
    ['schools', schools.count ?? 0],
    ...roles.map((r, i) => [r, people[i]!.count ?? 0]),
  ]) as AdminTotals
}

/** Waiting teachers and «Завуч» requests of every school, the longest wait first. */
export async function getAdminTeacherQueues(): Promise<{ pending: TeacherRow[]; deputies: TeacherRow[] }> {
  const { supabase, locale } = await context()
  const [pending, deputies] = await Promise.all([
    teachers(supabase).eq('profiles.teacher_status', 'pending').limit(LIST),
    teachers(supabase)
      .not('school_admin_requested_at', 'is', null)
      .eq('profiles.role', 'teacher')
      .in('profiles.teacher_status', ['pending', 'verified'])
      .order('school_admin_requested_at')
      .limit(LIST),
  ])
  check('teacher queues', pending.error ?? deputies.error)
  const withSchool = (t: RawTeacher) => {
    const { row, changed } = teacherRow(t, locale)
    const school = t.profiles.schools ? schoolName(t.profiles.schools, locale) : undefined
    return { row: { ...row, school }, changed }
  }
  return {
    pending: pending
      .data!.map(withSchool)
      .sort((a, b) => a.changed.localeCompare(b.changed))
      .map((t) => t.row),
    deputies: deputies.data!.map((t) => withSchool(t).row),
  }
}

export type UnconfirmedEmail = { id: string; email: string; created: string; provider: string }

/** The only list of addresses in the product (CAP-A7). It uses the secret key, so it checks the caller itself [N6]. */
export async function getUnconfirmedEmails(now = Date.now()): Promise<UnconfirmedEmail[]> {
  if (!(await requireViewer()).isAdmin) return []
  const locale = (await getLocale()) as Locale
  const { data, error } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 1000 }) // newest first
  if (error) {
    console.error({ scope: 'admin.unconfirmed', code: error.code ?? 'unknown' })
    return []
  }
  return data.users
    .filter((u) => u.email && !u.email_confirmed_at && now - Date.parse(u.created_at) < 30 * 86_400_000)
    .map((u) => ({
      id: u.id,
      email: u.email!,
      created: formatShortDate(u.created_at, locale),
      provider: String(u.app_metadata.provider ?? 'email'),
    }))
}

const SCHOOL = 'id, slug, name_ru, name_kk, name_en, city, email_domains, require_guardian_consent, is_active' as const
type RawSchool = SchoolName & {
  id: string
  slug: string
  city: string | null
  email_domains: string[]
  require_guardian_consent: boolean
  is_active: boolean
}
const schoolRow = (s: RawSchool, locale: Locale): SchoolRow => ({
  id: s.id,
  slug: s.slug,
  name: schoolName(s, locale),
  nameRu: s.name_ru,
  nameKk: s.name_kk ?? '',
  nameEn: s.name_en ?? '',
  city: s.city ?? '',
  emailDomains: s.email_domains,
  requireGuardianConsent: s.require_guardian_consent,
  isActive: s.is_active,
})

export async function getSchool(id: string): Promise<SchoolRow | null> {
  const { supabase, locale } = await context()
  const { data, error } = await supabase.from('schools').select(SCHOOL).eq('id', id).maybeSingle()
  check('school', error)
  return data && schoolRow(data, locale)
}

export async function getSchools(): Promise<(SchoolRow & { students: number; teachers: number })[]> {
  const { supabase, locale } = await context()
  const { data, error } = await supabase.from('schools').select(SCHOOL).order('name_ru').limit(LIST)
  check('schools', error)
  const count = (id: string) =>
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', id)
      .not('onboarded_at', 'is', null)
  return Promise.all(
    data!.map(async (s) => {
      const [people, staff] = await Promise.all([
        count(s.id).eq('role', 'student'),
        count(s.id).in('role', ['teacher', 'school_admin']),
      ])
      check('schools', people.error ?? staff.error)
      return { ...schoolRow(s, locale), students: people.count ?? 0, teachers: staff.count ?? 0 }
    }),
  )
}

export async function getInvites() {
  const { supabase, locale } = await context()
  const [invites, members] = await Promise.all([
    supabase
      .from('committee_invites')
      .select('id, code_hint, institution_name, max_uses, used_count, expires_at, revoked_at')
      .order('created_at', { ascending: false })
      .limit(LIST),
    supabase
      .from('committee_members')
      .select('user_id, institution_name, verified_at, revoked_at, profiles(display_name)')
      .order('verified_at', { ascending: false })
      .limit(LIST),
  ])
  check('invites', invites.error ?? members.error)
  return {
    invites: invites.data!.map((i) => ({
      id: i.id,
      institution: i.institution_name,
      hint: i.code_hint,
      left: i.max_uses - i.used_count,
      max: i.max_uses,
      expires: formatDateWithYear(i.expires_at, locale),
      status: inviteStatus(i),
    })),
    members: members.data!.map((m) => ({
      id: m.user_id,
      name: m.profiles.display_name,
      institution: m.institution_name,
      joined: formatDateWithYear(m.verified_at, locale),
      revoked: m.revoked_at !== null,
    })),
  }
}
export type InviteRow = Awaited<ReturnType<typeof getInvites>>['invites'][number]
export type MemberRow = Awaited<ReturnType<typeof getInvites>>['members'][number]
