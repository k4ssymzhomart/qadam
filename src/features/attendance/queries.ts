// The attendance board (P3 §6), for curators and for coordinators at the scanner. RLS hides the list from everybody
// else; this file does not even ask for it on their behalf.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDate, formatTime } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import { markWindow } from './feedback'
import type { AttendanceBoardData, AttendanceRowData, CoordinatorGrant } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
const LIST = 1000
/** `adjust_hours` accepts corrections for a week. */
const CORRECTIONS = 7 * 86_400_000

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}

/** What every member of the school's staff may see: counts, no people. */
export type AttendanceHeader = Pick<
  AttendanceBoardData,
  'initiativeId' | 'title' | 'dateLabel' | 'status' | 'capacity' | 'registered' | 'ended' | 'signupClosed'
>
export type AttendanceView =
  | (AttendanceHeader & { notCurator: true })
  /** `grants`: live coordinators of this action, for curators only */
  | (AttendanceBoardData & { notCurator: false; grants: CoordinatorGrant[] })

/**
 * null when the action does not exist for this viewer. `notCurator` also answers people without a grant at `/scan`.
 * The rights are those of `private.can_curate_initiative` and of the live grants; the database checks both again.
 */
export async function getAttendanceBoard(
  id: string,
  viewer: Viewer,
  locale: Locale,
  now = new Date(),
): Promise<AttendanceView | null> {
  const supabase = await createClient()
  const { data: action, error } = await supabase
    .from('initiatives')
    .select(
      `id, school_id, title, status, starts_at, ends_at, signup_deadline, capacity, registered_count, hours_awarded, created_by,
       approved_by`,
    )
    .eq('id', id)
    .maybeSingle()
  check('attendance', error)
  if (!action) return null

  const ended = now.getTime() >= Date.parse(action.ends_at)
  const signupClosesAt = action.signup_deadline ?? action.starts_at
  const header: AttendanceHeader = {
    initiativeId: action.id,
    title: action.title,
    // «19 декабря, 10:00–13:00»
    dateLabel: `${formatDate(action.starts_at, locale)}, ${formatTime(action.starts_at, locale)}–${formatTime(action.ends_at, locale)}`,
    status: action.status,
    capacity: action.capacity,
    registered: action.registered_count,
    ended,
    signupClosed: now.getTime() >= Date.parse(signupClosesAt),
  }

  const ofSchool = viewer.isStaff && viewer.schoolId === action.school_id
  const principal = viewer.isAdmin || (viewer.isSchoolAdmin && ofSchool)
  const curates = principal || (ofSchool && [action.created_by, action.approved_by].includes(viewer.id))
  const holdsGrant = viewer.liveGrants.some(
    (g) => (g.scope === 'initiative' && g.id === id) || (g.scope === 'school' && g.id === action.school_id),
  )
  if (!curates && !holdsGrant) return { ...header, notCurator: true }

  const [signups, legal, details, grants] = await Promise.all([
    supabase
      .from('initiative_signups')
      .select(
        `id, user_id, status, attended_at, confirmed_at,
         profiles!initiative_signups_user_id_fkey(display_name, grade, avatar_preset)`,
      )
      .eq('initiative_id', id)
      .neq('status', 'cancelled')
      .order('registered_at')
      .order('id')
      .limit(LIST),
    curates ? legalNames(supabase, id) : new Map<string, string>(),
    curates ? signupDetails(supabase, id) : new Map<string, SignupDetails>(),
    curates ? getInitiativeGrants(supabase, id, locale, now) : [],
  ])
  check('attendance list', signups.error)

  const people = signups.data!.map((s) => ({
    ...s,
    name: legal.get(s.user_id) ?? s.profiles?.display_name ?? '',
    gradeLabel: s.profiles?.grade ? formatGrade(s.profiles.grade, locale) : null,
    avatarPreset: s.profiles?.avatar_preset ?? null,
  }))
  const { compare } = new Intl.Collator(locale)
  const listed = people.filter((s) => s.status !== 'waitlisted').sort((a, b) => compare(a.name, b.name))
  const rows = listed.map((s): AttendanceRowData => {
    // Coordinators mark people; hours and reports stay with the curator.
    const { hours = null, dispute_message: dispute = null } = details.get(s.id) ?? {}
    return {
      signupId: s.id,
      userId: s.user_id,
      name: s.name,
      gradeLabel: s.gradeLabel,
      avatarPreset: s.avatarPreset,
      status: s.status,
      markedAtLabel: s.status === 'attended' && s.attended_at ? formatTime(s.attended_at, locale) : null,
      hours: hours ?? action.hours_awarded,
      hoursChanged: hours !== null && hours !== action.hours_awarded,
      confirmed: s.confirmed_at !== null,
      dispute,
    }
  })
  return {
    ...header,
    notCurator: false,
    startsAt: action.starts_at,
    signupClosesAt,
    endsAt: action.ends_at,
    hoursAwarded: action.hours_awarded,
    rows,
    queue: people
      .filter((s) => s.status === 'waitlisted')
      .map((s, i) => ({
        signupId: s.id,
        name: s.name,
        gradeLabel: s.gradeLabel,
        avatarPreset: s.avatarPreset,
        position: i + 1,
      })),
    window: markWindow({ startsAt: action.starts_at, endsAt: action.ends_at, now }),
    unconfirmed: rows.filter((r) => r.status === 'attended' && !r.confirmed).length,
    // Every confirmed row has exactly one certificate (R9).
    certificatesIssued: rows.filter((r) => r.confirmed).length,
    mode: curates ? 'curator' : 'coordinator',
    canAdjust:
      principal && people.some((s) => s.confirmed_at && now.getTime() - Date.parse(s.confirmed_at) < CORRECTIONS),
    grants,
  }
}

// The generator of the types does not know that both may be empty
type SignupDetails = { hours: number | null; dispute_message: string | null }

/** Hours and reports by signup id. The table does not give these columns out (N8); curators get them from here. */
async function signupDetails(supabase: Client, initiativeId: string): Promise<Map<string, SignupDetails>> {
  const { data, error } = await supabase.rpc('signup_details', { p_initiative_id: initiativeId }).limit(LIST)
  check('signup details', error)
  return new Map(data!.map(({ signup_id, ...details }) => [signup_id, details]))
}

const fullName = (p: { first_name: string | null; last_name: string | null } | null | undefined) =>
  [p?.first_name, p?.last_name].filter(Boolean).join(' ')

/** «Аружан Серикова» by user id. Asked for curators only; RLS gives legal names to the school's staff. */
async function legalNames(supabase: Client, initiativeId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('initiative_signups')
    .select(
      `user_id, profiles!initiative_signups_user_id_fkey(
         profile_private!profile_private_user_id_fkey(first_name, last_name))`,
    )
    .eq('initiative_id', initiativeId)
    .neq('status', 'cancelled')
    .limit(LIST)
  check('legal names', error)
  return new Map(
    data!.flatMap((s) => {
      const name = fullName(s.profiles?.profile_private)
      return name ? [[s.user_id, name] as const] : []
    }),
  )
}

/** Live grants for this action alone; grants for the whole school are managed in the school hub. */
async function getInitiativeGrants(
  supabase: Client,
  initiativeId: string,
  locale: Locale,
  now: Date,
): Promise<CoordinatorGrant[]> {
  const { data, error } = await supabase
    .from('coordinator_grants')
    .select(
      `id, user_id, expires_at,
       student:profiles!coordinator_grants_user_id_fkey(
         display_name, profile_private!profile_private_user_id_fkey(first_name, last_name))`,
    )
    .eq('scope', 'initiative')
    .eq('initiative_id', initiativeId)
    .is('revoked_at', null)
    .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`)
    .order('created_at')
    .limit(LIST)
  check('grants', error)
  return data!.map((g) => ({
    id: g.id,
    userId: g.user_id,
    name: fullName(g.student?.profile_private) || (g.student?.display_name ?? ''),
    untilLabel: g.expires_at ? `${formatDate(g.expires_at, locale)}, ${formatTime(g.expires_at, locale)}` : null,
  }))
}
