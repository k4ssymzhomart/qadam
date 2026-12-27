// The signed-in person, read once per request (docs/03 §5.13 + the P2 fields). RLS and the RPCs decide what they may
// do; these flags only choose what to render.
import 'server-only'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { defaultLocale, isLocale, type Locale } from '@/i18n/locales'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { readClaims } from './claims'
import { loginHref } from './login-href'
import { onboardingHref, roleHome, type Role, type SelfServiceRole } from './routes'

type Enums = Database['public']['Enums']
type VerifiedVia = 'join_code' | 'campaign' | 'email_domain' | 'staff'

export type Viewer = {
  id: string
  role: Role
  schoolId: string | null
  onboarded: boolean
  teacherStatus: Enums['teacher_status']
  /** student + onboarded + confirmed by the school */
  isStudentMember: boolean
  /** teacher or school_admin with teacher_status = 'verified' */
  isStaff: boolean
  isSchoolAdmin: boolean
  isCommittee: boolean
  isAdmin: boolean
  locale: Locale
  displayName: string
  avatarPreset: string | null
  liveGrants: { scope: Enums['coordinator_scope']; id: string; expiresAt: string | null }[]
  grade: number | null
  schoolVerifiedVia: VerifiedVia | null
  membershipDeclined: boolean
  deletionRequestedAt: string | null
  institution: string | null
  committeeSeatRevoked: boolean
}

type Client = Awaited<ReturnType<typeof createClient>>
async function readUserId(supabase: Client): Promise<string | null> {
  const claims = await readClaims(supabase)
  if (claims === undefined) throw new Error('viewer: no answer from auth')
  return claims?.sub ?? null
}

/**
 * `null` when signed out. Throws when Auth or the database does not answer: guessing «signed out» would lead to /login, where
 * the phone forgets its owner, and guessing «not onboarded» would restart onboarding.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient()
  const id = await readUserId(supabase)
  if (!id) return null

  const now = new Date().toISOString()
  const [profile, own, seat, grants] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'role, school_id, onboarded_at, teacher_status, locale, display_name, avatar_preset, grade, school_verified_at, school_verified_via',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('profile_private')
      .select('deletion_requested_at, membership_declined_at')
      .eq('user_id', id)
      .maybeSingle(),
    supabase.from('committee_members').select('institution_name, revoked_at').eq('user_id', id).maybeSingle(),
    supabase
      .from('coordinator_grants')
      .select('scope, scope_id, expires_at')
      .eq('user_id', id)
      .is('revoked_at', null)
      .or(`expires_at.is.null,expires_at.gt.${now}`),
  ])
  const error = profile.error ?? own.error ?? seat.error ?? grants.error
  if (error) throw new Error(`viewer: ${error.code}`)

  const p = profile.data
  const role: Role = p?.role ?? 'student'
  const onboarded = Boolean(p?.onboarded_at)
  const verifiedStaff = p?.teacher_status === 'verified'
  return {
    id,
    role,
    schoolId: p?.school_id ?? null,
    onboarded,
    teacherStatus: p?.teacher_status ?? 'none',
    isStudentMember: role === 'student' && onboarded && Boolean(p?.school_verified_at),
    isStaff: verifiedStaff && (role === 'teacher' || role === 'school_admin'),
    isSchoolAdmin: verifiedStaff && role === 'school_admin',
    isCommittee: role === 'committee' && seat.data !== null && !seat.data.revoked_at,
    isAdmin: role === 'admin',
    locale: isLocale(p?.locale) ? p.locale : defaultLocale,
    displayName: p?.display_name ?? '',
    avatarPreset: p?.avatar_preset ?? null,
    // scope_id is a generated column, so its type allows null; coordinator_grants_scope_ck does not.
    liveGrants: (grants.data ?? []).flatMap((g) =>
      g.scope_id ? [{ scope: g.scope, id: g.scope_id, expiresAt: g.expires_at }] : [],
    ),
    grade: p?.grade ?? null,
    schoolVerifiedVia: (p?.school_verified_via ?? null) as VerifiedVia | null,
    membershipDeclined: Boolean(own.data?.membership_declined_at),
    deletionRequestedAt: own.data?.deletion_requested_at ?? null,
    institution: seat.data?.institution_name ?? null,
    committeeSeatRevoked: Boolean(seat.data?.revoked_at),
  }
})

/**
 * The proxy sends signed-out visitors of a page to `/login?next=…`; this is for Server Actions, which it lets through,
 * and for a session that ended in between.
 */
export async function requireViewer(): Promise<Viewer> {
  return (await getViewer()) ?? redirect(await loginHref())
}

export async function requireOnboarded(opts: { roleHint?: SelfServiceRole } = {}): Promise<Viewer> {
  const viewer = await requireViewer()
  return viewer.onboarded ? viewer : redirect(onboardingHref(opts.roleHint))
}

export const hasRole = (viewer: Viewer, ...roles: Role[]): boolean => roles.includes(viewer.role)

/** Only for intended redirects (`/hackathons` for staff). A wrong role otherwise renders NoAccessScreen (C7). */
export async function requireRole(...roles: Role[]): Promise<Viewer> {
  const viewer = await requireOnboarded()
  return hasRole(viewer, ...roles) ? viewer : redirect(roleHome(viewer))
}

/**
 * Every `/teacher/*` page except `/teacher` calls this and renders NoAccessScreen with the returned reason. A teacher
 * whom the school turned down goes to `/teacher`, which says so and why (docs/01 §4.3).
 */
export function staffGate(viewer: Viewer): 'teacherPending' | null {
  if (viewer.isStaff) return null
  return viewer.teacherStatus === 'rejected' || viewer.teacherStatus === 'revoked'
    ? redirect('/teacher')
    : 'teacherPending'
}

/** For Server Actions that write the caller's own rows: the RPC or RLS decides the rest, so no profile is read. */
export async function requireUserId(supabase: Client): Promise<string> {
  return (await readUserId(supabase)) ?? redirect(await loginHref())
}
