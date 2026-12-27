'use server'
// Sign-in, sign-up and passwords (P2 §5.5). Passwords go to Supabase Auth and nowhere else: never logged, never
// returned (N7). Answers never reveal whether an account exists.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { z } from 'zod'
import { dropPendingLaunchProfile } from '@/features/launch/complete-profile'
import { loginHref } from '@/lib/auth/login-href'
import { onboardingHref, safeNext } from '@/lib/auth/routes'
import { requireUserId } from '@/lib/auth/viewer'
import { authError, type ActionResult } from '@/lib/errors'
import { getSiteUrl } from '@/lib/site-url'
import { createClient, createLetterClient } from '@/lib/supabase/server'
import { maskEmail } from './email'
import { forgetSignUp, rememberSignUp, settleAfterCode } from './first-password'
import { chooseAccount } from './google'
import { syncLocaleCookie } from './locale'
import { withAuthRetry } from './retry'
import { Email, NewPassword, Otp } from './schemas'

const Where = { next: z.string().optional(), role: z.string().optional() }
const EmailInput = z.object({ email: Email, ...Where })
const CodeInput = z.object({ email: Email, token: Otp, password: NewPassword.optional(), ...Where })
const PasswordInput = z.object({ email: Email, password: z.string().min(1).max(1000), ...Where })
const SignUpInput = z.object({ email: Email, password: NewPassword, ...Where })

/** Where a sign-in ends: the wanted page, or onboarding, which sends people who finished it to their role home. */
const destination = ({ next, role }: { next?: string; role?: string }) => (next ? safeNext(next) : onboardingHref(role))

const refuse = (code: string, field?: string) => ({
  ok: false as const,
  error: { ...authError({ code }), ...(field && { field }) },
})
const badEmail = () => refuse('email_address_invalid', 'email')
/** `custom` is the 72-byte rule of `NewPassword`; everything else about a new password is «too short». */
const badPassword = (error: z.ZodError) =>
  refuse(error.issues.some((i) => i.code === 'custom') ? 'password_too_long' : 'weak_password', 'password')
/** Codes only: an Auth message can quote the address. */
const log = (scope: string, error: { code?: string }) => console.error({ scope, code: error.code ?? 'unknown' })

/**
 * Auth's limits on letters: a 60 s pause per address, and so many an hour for the whole project. Who meets them tells
 * who has an account (a registered address gets no sign-up letter, an unknown one no reset letter), so the answer is the
 * one for a letter sent. The seconds that Auth names for a pause stay here too: they would tell the same.
 */
const isMailLimit = (error: { code?: string }) => error.code === 'over_email_send_rate_limit'
/** «email rate limit exceeded», as opposed to «you can only request this after 42 seconds» */
const isHourlyLimit = (error: { message?: string }) => /rate limit exceeded/i.test(error.message ?? '')

/**
 * Throwaway mailboxes: one coupon for a person (P6 §0 item 12). Asked before Auth, so the answer says nothing about an
 * account. When the list cannot be read the letter goes out, and the coupon is refused later.
 */
async function isBlockedDomain(email: string): Promise<boolean> {
  const { data, error } = await createLetterClient().rpc('email_domain_allowed', { p_email: email })
  if (error) log('auth.email_domain', error)
  return data === false
}
const blockedDomain = () => ({ ok: false as const, error: { key: 'errors.email_domain_blocked', field: 'email' } })

/** The PKCE verifier cookie belongs to one host, so Google must return to the host the visitor is on (C13). */
export async function startGoogle(form: FormData): Promise<void> {
  const text = (name: string) => {
    const v = form.get(name)
    return typeof v === 'string' && v ? v : undefined
  }
  const next = destination({ next: text('next'), role: text('role') })
  await dropPendingLaunchProfile()
  const h = await headers()
  const origin = h.get('origin') ?? `https://${h.get('x-forwarded-host') ?? h.get('host')}`
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`, queryParams: chooseAccount },
  })
  if (error) log('auth.google', error)
  redirect(error || !data.url ? '/login?error=oauth_start' : data.url)
}

export async function sendEmailCode(input: unknown): Promise<ActionResult<{ sentAt: number }>> {
  const parsed = EmailInput.safeParse(input)
  if (!parsed.success) return badEmail()
  const { email } = parsed.data
  if (await isBlockedDomain(email)) return blockedDomain()
  const locale = await getLocale()
  const { error } = await withAuthRetry(() =>
    createLetterClient().auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true, // one panel for both, so nothing reveals who has an account (C10)
        emailRedirectTo: getSiteUrl() + destination(parsed.data),
        data: { locale },
      },
    }),
  )
  await forgetSignUp(email)
  if (error) log('auth.email_code', error)
  // Every address gets a code, so a spent hourly limit says nothing about this one, and nobody waits for it in vain
  if (error && (!isMailLimit(error) || isHourlyLimit(error))) return { ok: false, error: authError(error) }
  return { ok: true, data: { sentAt: Date.now() } }
}

/**
 * `password`: the one typed last on the sign-up page. Auth keeps the first password of an address that is not confirmed
 * yet, whoever typed it; with the code the address is proven, so the last one counts.
 */
export async function verifyEmailCode(input: unknown): Promise<ActionResult> {
  const parsed = CodeInput.safeParse(input)
  if (!parsed.success) return refuse('otp_expired')
  const { email, token, password } = parsed.data
  const supabase = await createClient()
  const { data, error } = await withAuthRetry(() => supabase.auth.verifyOtp({ email, token, type: 'email' }))
  if (error) return { ok: false, error: authError(error) }
  if (data.user) await settleAfterCode(supabase, data.user, password)
  await syncLocaleCookie(supabase)
  redirect(destination(parsed.data))
}

export async function signInWithPassword(input: unknown): Promise<ActionResult> {
  const parsed = PasswordInput.safeParse(input)
  if (!parsed.success) return refuse('invalid_credentials')
  const { email, password } = parsed.data
  const supabase = await createClient()
  const { error } = await withAuthRetry(() => supabase.auth.signInWithPassword({ email, password }))
  if (error) return { ok: false, error: authError(error) }
  await syncLocaleCookie(supabase)
  redirect(destination(parsed.data))
}

/** Always the same answer: Auth itself mails a known address nothing, and we must not tell the two apart. */
export async function signUpWithPassword(input: unknown): Promise<ActionResult<{ maskedEmail: string }>> {
  const parsed = SignUpInput.safeParse(input)
  if (!parsed.success)
    return parsed.error.issues.some((i) => i.path[0] === 'email') ? badEmail() : badPassword(parsed.error)
  const { email, password } = parsed.data
  if (await isBlockedDomain(email)) return blockedDomain()
  const locale = await getLocale()
  const askedAt = Date.now()
  const { data, error } = await withAuthRetry(() =>
    createLetterClient().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: getSiteUrl() + destination(parsed.data), data: { locale, password_set: true } },
    }),
  )
  await rememberSignUp(email, data.user, askedAt)
  const taken = error && ['user_already_exists', 'email_exists'].includes(error.code ?? '')
  if (error && !taken) {
    log('auth.sign_up', error)
    if (!isMailLimit(error)) return { ok: false, error: authError(error) }
  }
  return { ok: true, data: { maskedEmail: maskEmail(email) } }
}

export async function resendConfirmation(input: unknown): Promise<ActionResult<{ sentAt: number }>> {
  const parsed = EmailInput.safeParse(input)
  if (!parsed.success) return badEmail()
  const { error } = await withAuthRetry(() =>
    createLetterClient().auth.resend({
      type: 'signup',
      email: parsed.data.email,
      options: { emailRedirectTo: getSiteUrl() + destination(parsed.data) },
    }),
  )
  if (error) log('auth.resend', error)
  if (error && !isMailLimit(error)) return { ok: false, error: authError(error) }
  return { ok: true, data: { sentAt: Date.now() } }
}

/** The answer never depends on the account, the address or the mail server. */
export async function requestPasswordReset(input: unknown): Promise<ActionResult> {
  const parsed = EmailInput.safeParse(input)
  if (parsed.success) {
    const { email } = parsed.data
    const { error } = await withAuthRetry(() =>
      createLetterClient().auth.resetPasswordForEmail(email, {
        redirectTo: `${getSiteUrl()}/me/settings?section=password`,
      }),
    )
    await forgetSignUp(email)
    if (error) log('auth.reset', error)
  }
  return { ok: true, data: undefined }
}

export async function updatePassword(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ password: NewPassword }).safeParse(input)
  if (!parsed.success) return badPassword(parsed.error)
  const supabase = await createClient()
  await requireUserId(supabase)
  const { password } = parsed.data
  const { error } = await withAuthRetry(() => supabase.auth.updateUser({ password, data: { password_set: true } }))
  return error ? { ok: false, error: { ...authError(error), field: 'password' } } : { ok: true, data: undefined }
}

/** This device only: supabase-js would end every session by default (C1). */
export async function signOut(): Promise<ActionResult> {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: 'local' })
  return { ok: true, data: undefined }
}

/** Auth is asked first: without a live session it would end nothing and still report success. */
export async function signOutEverywhere(): Promise<ActionResult<{ everywhere: boolean }>> {
  const supabase = await createClient()
  const { error: gone } = await supabase.auth.getUser()
  if (gone?.name === 'AuthSessionMissingError') redirect(await loginHref())
  const { error } = await supabase.auth.signOut({ scope: 'global' })
  if (error) await supabase.auth.signOut({ scope: 'local' })
  return { ok: true, data: { everywhere: !error } }
}
