'use server'
// Onboarding (P2 §5.5). complete_onboarding alone sets the role, the school and the consent; nothing here trusts a
// role or a school id from the browser beyond passing it on for that function to check.
import { refresh } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getLocale } from 'next-intl/server'
import { z } from 'zod'
import { PRIVACY_VERSION } from '@/config/legal'
import { track } from '@/features/analytics/track'
import { InviteCode, SchoolCode } from '@/features/auth/schemas'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import type { Locale } from '@/i18n/locales'
import { roleHome } from '@/lib/auth/routes'
import { requireUserId, requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import { Interests, OnboardingInput } from './schemas'

/** How the account was made. Hints from the browser, so an unknown value falls back instead of failing. */
const SignupHint = z.object({
  method: z.enum(['google', 'email_code', 'password']).optional().catch(undefined),
  source: z.enum(['organic', 'showcase', 'invite']).catch('organic'),
})

const invalid = { ok: false as const, error: { key: 'errors.invalid_input' } }

const isOnboarded = (error: { message: string }) => error.message === 'already_onboarded'

/** For a form that came too late: whoever this account turned out to be, its own home is the way on. */
async function goHome(): Promise<never> {
  refresh()
  redirect(roleHome(await requireViewer()), 'replace')
}

type Completed = {
  verified: boolean
  /** Saved before this call: the reply to an earlier one was lost, or another tab was faster */
  already?: { grade: number }
}

export async function completeOnboarding(input: unknown): Promise<ActionResult<Completed>> {
  const parsed = OnboardingInput.safeParse(input)
  if (!parsed.success) return invalid
  const v = parsed.data
  const supabase = await createClient()
  const userId = await requireUserId(supabase)
  const locale = (await getLocale()) as Locale

  const { data: profile, error } = await supabase.rpc('complete_onboarding', {
    p_role: v.role,
    p_first_name: v.firstName,
    p_last_name: v.lastName,
    p_accept_terms: v.consent,
    p_privacy_version: PRIVACY_VERSION,
    p_locale: locale,
    ...(v.role === 'student' && { p_school_id: v.schoolId, p_grade: v.grade, p_join_code: v.joinCode }),
    ...(v.role === 'teacher' && {
      p_school_id: v.schoolId,
      p_patronymic: v.patronymic,
      p_display_name: v.displayName,
      p_subjects: v.subjects,
      p_request_school_admin: v.deputy,
    }),
    ...(v.role === 'committee' && { p_invite_code: v.inviteCode, p_staff_title: v.position }),
  })
  if (error && isOnboarded(error)) {
    const viewer = await requireViewer()
    if (v.role !== 'student' || viewer.role !== 'student' || viewer.grade === null) return goHome()
    refresh()
    return { ok: true, data: { verified: viewer.isStudentMember, already: { grade: viewer.grade } } }
  }
  if (error) {
    console.error({ scope: 'onboarding.complete', code: error.code })
    return { ok: false, error: dbError(error) }
  }

  const hint = SignupHint.parse(input)
  const { data: auth } = await supabase.auth.getClaims()
  const provider = auth?.claims?.app_metadata?.provider === 'google' ? 'google' : 'email_code'
  const who = {
    userId,
    role: v.role,
    schoolId: profile?.school_id,
    grade: profile?.grade,
    locale,
    userAgent: (await headers()).get('user-agent'),
  }
  await track('signup_completed', { method: hint.method ?? provider, source: hint.source }, who)
  const verified = v.role === 'student' && Boolean(profile?.school_verified_at)
  if (verified) await track('school_verified', { method: profile?.school_verified_via }, who)

  refresh() // also drops the page kept for Back and Forward, which still asks for the first answers
  if (v.role === 'student') return { ok: true, data: { verified } }
  after(flushTelegram) // the school hears about a new teacher
  redirect(v.role === 'teacher' ? '/teacher' : '/committee', 'replace')
}

/** The institution behind an invite. A wrong, expired or used-up code all read the same. */
export async function checkInvite(input: unknown): Promise<ActionResult<{ institution: string }>> {
  const parsed = z.object({ code: InviteCode }).safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invite_invalid', field: 'code' } }
  const supabase = await createClient()
  await requireUserId(supabase)
  const { data, error } = await supabase.rpc('check_committee_invite', { p_invite_code: parsed.data.code })
  if (error && isOnboarded(error)) return goHome()
  if (error) return { ok: false, error: dbError(error) }
  return data ? { ok: true, data: { institution: data } } : { ok: false, error: { key: 'errors.invite_invalid' } }
}

export async function saveInterests(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ interests: Interests }).safeParse(input)
  if (!parsed.success) return invalid
  const supabase = await createClient()
  const id = await requireUserId(supabase)
  const { error } = await supabase.from('profiles').update({ interests: parsed.data.interests }).eq('id', id)
  if (error) return { ok: false, error: dbError(error) }
  refresh()
  return { ok: true, data: undefined }
}

/** `verified: false` is a wrong code: the database answers instead of raising, so its attempt still counts (C2). */
export async function submitSchoolJoinCode(input: unknown): Promise<ActionResult<{ verified: boolean }>> {
  const parsed = z.object({ code: SchoolCode }).safeParse(input)
  if (!parsed.success) return { ok: true, data: { verified: false } }
  const supabase = await createClient()
  const userId = await requireUserId(supabase)
  const { data, error } = await supabase.rpc('submit_school_join_code', { p_join_code: parsed.data.code })
  const already = error?.message === 'already_verified'
  if (error && !already) return { ok: false, error: dbError(error) }
  if (data) {
    await track('school_verified', { method: 'join_code' }, { userId, role: 'student' })
    after(flushTelegram) // «Школа тебя подтвердила»
  }
  const verified = already || Boolean(data)
  if (verified) refresh()
  return { ok: true, data: { verified } }
}

/** A rejected teacher asks again, for another school if they picked one (docs/01 US-AUTH-06). */
export async function reapplyTeacher(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ schoolId: z.uuid().optional() }).safeParse(input)
  if (!parsed.success) return invalid
  const supabase = await createClient()
  await requireUserId(supabase)
  const { error } = await supabase.rpc('reapply_teacher', { p_school_id: parsed.data.schoolId })
  if (error) return { ok: false, error: dbError(error) }
  refresh()
  return { ok: true, data: undefined }
}
