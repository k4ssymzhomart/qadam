// The launch hand-over (docs/04 §3.6, §3.8; P2-S13): /go stores the profile form in an httpOnly cookie before the
// Google redirect, and /auth/callback finishes onboarding from it. P6's startLaunchGoogle writes the cookie.
import 'server-only'
import type { JwtPayload, SupabaseClient } from '@supabase/supabase-js'
import { cookies, headers } from 'next/headers'
import { z } from 'zod'
import { track } from '@/features/analytics/track'
import type { Database } from '@/lib/supabase/types'

export const LAUNCH_COOKIE = 'qadam_launch' // httpOnly, Secure, SameSite=Lax, 15 min
export const LaunchCookie = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  first_name: z.string().trim().min(1).max(60),
  last_name: z.string().trim().min(1).max(60),
  grade: z.number().int().min(5).max(11),
  locale: z.enum(['ru', 'kk', 'en']),
  privacy_version: z.string().max(20),
})
export type LaunchProfile = z.infer<typeof LaunchCookie>

export const encodeLaunchCookie = (v: LaunchProfile) => Buffer.from(JSON.stringify(v)).toString('base64url')
export const decodeLaunchCookie = (raw: string): LaunchProfile =>
  LaunchCookie.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')))

/** The first way this account signed in; Auth counts a password and a code as one. */
export const signInMethod = (claims: JwtPayload): 'google' | 'email_code' =>
  claims.app_metadata?.provider === 'google' ? 'google' : 'email_code'

/** `complete_onboarding` for a student of a launch: from the cookie after Google, or from the form of «Последний шаг» */
export async function onboardStudent(
  supabase: SupabaseClient<Database>,
  claims: JwtPayload,
  launch: LaunchProfile,
  schoolId: string | undefined,
): Promise<{ code: string; message: string } | null> {
  const { data: profile, error } = await supabase.rpc('complete_onboarding', {
    p_role: 'student',
    p_first_name: launch.first_name,
    p_last_name: launch.last_name,
    p_grade: launch.grade,
    p_campaign_slug: launch.slug,
    p_school_id: schoolId,
    p_accept_terms: true,
    p_privacy_version: launch.privacy_version,
    p_locale: launch.locale,
  })
  if (error) return error
  const who = {
    userId: claims.sub,
    role: 'student' as const,
    schoolId: profile?.school_id,
    grade: profile?.grade,
    locale: launch.locale,
    userAgent: (await headers()).get('user-agent'),
  }
  await track('signup_completed', { method: signInMethod(claims), source: 'campaign' }, who)
  if (profile?.school_verified_at) await track('school_verified', { method: profile.school_verified_via }, who)
  return null
}

// Never the message: it can quote the row, names included.
const logFailure = (code: string) => console.error({ scope: 'launch.complete_profile', code })

/** `/go/<slug>` while a sign-in begun there is under way */
export async function pendingLaunchPath(): Promise<string | null> {
  const raw = (await cookies()).get(LAUNCH_COOKIE)?.value
  try {
    return raw ? `/go/${decodeLaunchCookie(raw).slug}` : null
  } catch {
    return null
  }
}

/**
 * The form of /go belongs to the sign-in it was sent with. When that one is cancelled or fails, or when somebody starts
 * another one from /login, nothing of it may reach the next person on this phone.
 */
export const dropPendingLaunchProfile = async (): Promise<void> => {
  ;(await cookies()).delete(LAUNCH_COOKIE)
}

/** Never throws: a student who signed in always reaches /go, where the form shows again if this did not work. */
export async function completePendingLaunchProfile(supabase: SupabaseClient<Database>, next: string): Promise<void> {
  try {
    const jar = await cookies()
    const raw = jar.get(LAUNCH_COOKIE)?.value
    if (!raw) return
    jar.delete(LAUNCH_COOKIE)

    const launch = decodeLaunchCookie(raw)
    if (next !== `/go/${launch.slug}`) return

    const { data: auth } = await supabase.auth.getClaims()
    const claims = auth?.claims
    if (!claims?.sub) return
    const { data: profile } = await supabase.from('profiles').select('onboarded_at').eq('id', claims.sub).maybeSingle()
    if (profile?.onboarded_at) return

    const { data: campaign } = await supabase
      .from('campaigns')
      .select('school_id')
      .eq('slug', launch.slug)
      .maybeSingle()
    const error = await onboardStudent(supabase, claims, launch, campaign?.school_id)
    if (error) logFailure(error.code)
  } catch {
    logFailure('exception')
  }
}
