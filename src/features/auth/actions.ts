'use server'
// Sign-in, sign-up and passwords (P2 §5.5). Passwords go to Supabase Auth and nowhere else: never logged, never
// returned (N7). Answers never reveal whether an account exists.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { z } from 'zod'
import { onboardingHref, safeNext } from '@/lib/auth/routes'
import { requireUserId } from '@/lib/auth/viewer'
import { authError, type ActionResult } from '@/lib/errors'
import { getSiteUrl } from '@/lib/site-url'
import { createClient } from '@/lib/supabase/server'
import { maskEmail } from './email'
import { syncLocaleCookie } from './locale'
import { withAuthRetry } from './retry'
import { Email, NewPassword, Otp } from './schemas'

const Where = { next: z.string().optional(), role: z.string().optional() }
const EmailInput = z.object({ email: Email, ...Where })
const CodeInput = z.object({ email: Email, token: Otp, ...Where })
const PasswordInput = z.object({ email: Email, password: z.string().min(1).max(1000), ...Where })
const SignUpInput = z.object({ email: Email, password: NewPassword, ...Where })

/** Where a sign-in ends: the wanted page, or onboarding, which sends people who finished it to their role home. */
const destination = ({ next, role }: { next?: string; role?: string }) => (next ? safeNext(next) : onboardingHref(role))

const refuse = (code: string, field?: string) => ({
  ok: false as const,
  error: { ...authError({ code }), ...(field && { field }) },
})
const badEmail = () => refuse('email_address_invalid', 'email')
/** Codes only: an Auth message can quote the address. */
const log = (scope: string, error: { code?: string }) => console.error({ scope, code: error.code ?? 'unknown' })

/** The PKCE verifier cookie belongs to one host, so Google must return to the host the visitor is on (C13). */
export async function startGoogle(form: FormData): Promise<void> {
  const text = (name: string) => {
    const v = form.get(name)
    return typeof v === 'string' && v ? v : undefined
  }
  const next = destination({ next: text('next'), role: text('role') })
  const h = await headers()
  const origin = h.get('origin') ?? `https://${h.get('x-forwarded-host') ?? h.get('host')}`
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  })
  if (error) log('auth.google', error)
  redirect(error || !data.url ? '/login?error=oauth_start' : data.url)
}

export async function sendEmailCode(input: unknown): Promise<ActionResult<{ sentAt: number }>> {
  const parsed = EmailInput.safeParse(input)
  if (!parsed.success) return badEmail()
  const [supabase, locale] = await Promise.all([createClient(), getLocale()])
  const { error } = await withAuthRetry(() =>
    supabase.auth.signInWithOtp({
      email: parsed.data.email,
      options: {
        shouldCreateUser: true, // one panel for both, so nothing reveals who has an account (C10)
        emailRedirectTo: getSiteUrl() + destination(parsed.data),
        data: { locale },
      },
    }),
  )
  if (!error) return { ok: true, data: { sentAt: Date.now() } }
  log('auth.email_code', error)
  return { ok: false, error: authError(error) }
}

export async function verifyEmailCode(input: unknown): Promise<ActionResult> {
  const parsed = CodeInput.safeParse(input)
  if (!parsed.success) return refuse('otp_expired')
  const { email, token } = parsed.data
  const supabase = await createClient()
  const { error } = await withAuthRetry(() => supabase.auth.verifyOtp({ email, token, type: 'email' }))
  if (error) return { ok: false, error: authError(error) }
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
    return parsed.error.issues.some((i) => i.path[0] === 'email') ? badEmail() : refuse('weak_password', 'password')
  const { email, password } = parsed.data
  const [supabase, locale] = await Promise.all([createClient(), getLocale()])
  const { error } = await withAuthRetry(() =>
    supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: getSiteUrl() + destination(parsed.data), data: { locale } },
    }),
  )
  if (error && !['user_already_exists', 'email_exists'].includes(error.code ?? '')) {
    log('auth.sign_up', error)
    return { ok: false, error: authError(error) }
  }
  return { ok: true, data: { maskedEmail: maskEmail(email) } }
}

export async function resendConfirmation(input: unknown): Promise<ActionResult<{ sentAt: number }>> {
  const parsed = EmailInput.safeParse(input)
  if (!parsed.success) return badEmail()
  const supabase = await createClient()
  const { error } = await withAuthRetry(() =>
    supabase.auth.resend({
      type: 'signup',
      email: parsed.data.email,
      options: { emailRedirectTo: getSiteUrl() + destination(parsed.data) },
    }),
  )
  if (!error) return { ok: true, data: { sentAt: Date.now() } }
  log('auth.resend', error)
  return { ok: false, error: authError(error) }
}

/** The answer never depends on the account, the address or the mail server. */
export async function requestPasswordReset(input: unknown): Promise<ActionResult> {
  const parsed = EmailInput.safeParse(input)
  if (parsed.success) {
    const supabase = await createClient()
    const { error } = await withAuthRetry(() =>
      supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${getSiteUrl()}/me/settings?section=password`,
      }),
    )
    if (error) log('auth.reset', error)
  }
  return { ok: true, data: undefined }
}

export async function updatePassword(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ password: NewPassword }).safeParse(input)
  if (!parsed.success) return refuse('weak_password', 'password')
  const supabase = await createClient()
  await requireUserId(supabase)
  const { error } = await withAuthRetry(() => supabase.auth.updateUser({ password: parsed.data.password }))
  return error ? { ok: false, error: { ...authError(error), field: 'password' } } : { ok: true, data: undefined }
}

/** This device only: supabase-js would end every session by default (C1). */
export async function signOut(): Promise<ActionResult> {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: 'local' })
  return { ok: true, data: undefined }
}

export async function signOutEverywhere(): Promise<ActionResult<{ everywhere: boolean }>> {
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut({ scope: 'global' })
  if (error) await supabase.auth.signOut({ scope: 'local' })
  return { ok: true, data: { everywhere: !error } }
}
