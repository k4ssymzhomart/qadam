// The launch hand-over (docs/04 §3.6, §3.8; P2-S13): /go stores the profile form in an httpOnly cookie before the
// Google redirect, and /auth/callback finishes onboarding from it. P6's startLaunchGoogle writes the cookie.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { z } from 'zod'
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

// Never the message: it can quote the row, names included.
const logFailure = (code: string) => console.error({ scope: 'launch.complete_profile', code })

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
    const userId = auth?.claims?.sub
    if (!userId) return
    const { data: profile } = await supabase.from('profiles').select('onboarded_at').eq('id', userId).maybeSingle()
    if (profile?.onboarded_at) return

    const { data: campaign } = await supabase
      .from('campaigns')
      .select('school_id')
      .eq('slug', launch.slug)
      .maybeSingle()
    const { error } = await supabase.rpc('complete_onboarding', {
      p_role: 'student',
      p_first_name: launch.first_name,
      p_last_name: launch.last_name,
      p_grade: launch.grade,
      p_campaign_slug: launch.slug,
      p_school_id: campaign?.school_id,
      p_accept_terms: true,
      p_privacy_version: launch.privacy_version,
      p_locale: launch.locale,
    })
    if (error) logFailure(error.code)
  } catch {
    logFailure('exception')
  }
}
