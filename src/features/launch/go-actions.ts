'use server'
// The way to a coupon (prompt P6 §5.5): the form of `/go`, «Последний шаг» and the claim behind `ClaimNow`. The database decides
// each time. A refusal is a state of the page (docs/04 §4.5) and never a toast. Nothing here logs a name, a code or a token.
// Not in ./actions: the pages of a student would then carry the texts of the staff's forms (tests/unit/i18n/client-texts.test.ts).
import { isAuthRetryableFetchError, type JwtPayload } from '@supabase/supabase-js'
import { refresh } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getLocale } from 'next-intl/server'
import { PRIVACY_VERSION } from '@/config/legal'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { createClient } from '@/lib/supabase/server'
import { encodeLaunchCookie, LAUNCH_COOKIE, onboardStudent } from './complete-profile'
import { LAUNCH_COOKIE_MAX_AGE_S } from './config'
import { launchProfileError, launchProfileForm, LaunchProfileInput, launchSlug } from './go-schemas'
import { logFailure } from './log'
import { getCampaignForGo } from './queries'
import { couponViewState, refusalState } from './state'
import { stateValues } from './texts'
import type { ClaimResult, CouponStateName, GoCampaign, LaunchField, LaunchFormState, Refusal } from './types'

type Client = Awaited<ReturnType<typeof createClient>>

const goPath = (slug: string) => `/go/${slug}`
const couponPath = (slug: string) => `/me/coupon?c=${slug}`

/** The slug is bound to the form in the browser, so it is input like everything else. */
const isSlug = (slug: unknown): slug is string => launchSlug.safeParse(slug).success

const refusal = async (
  state: CouponStateName,
  slug: string,
  campaign: GoCampaign | null,
  email?: string | null,
): Promise<Refusal> => ({ state, values: stateValues(state, slug, campaign, await getLocale(), email) })
const noCampaign = (slug: unknown) => refusal('not_found', isSlug(slug) ? slug : '', null)

/** `undefined`: the network or the database did not answer, which says nothing about the campaign */
const readCampaign = (slug: string) => getCampaignForGo(slug).catch(() => undefined)

/** `null`: signed out. `undefined`: Auth did not answer, which says nothing about the person. */
async function whoAsks(supabase: Client): Promise<JwtPayload | null | undefined> {
  const { data, error } = await supabase.auth.getClaims()
  return data?.claims ?? (isAuthRetryableFetchError(error) ? undefined : null)
}

/** The proof of who starts here belongs to one host, so Google must return to the host the visitor is on (§0 item 14). */
export async function startLaunchGoogle(
  slug: string,
  _prev: LaunchFormState | null,
  form: FormData,
): Promise<LaunchFormState> {
  const values = launchProfileForm(form)
  if (!isSlug(slug)) return { values, refusal: await noCampaign(slug) }
  const parsed = LaunchProfileInput.safeParse(values)
  if (!parsed.success) return { values, error: launchProfileError(parsed.error) }

  const { first_name, last_name, grade } = parsed.data
  const locale = await getLocale()
  const launch = { slug, first_name, last_name, grade, locale, privacy_version: PRIVACY_VERSION }
  ;(await cookies()).set(LAUNCH_COOKIE, encodeLaunchCookie(launch), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: LAUNCH_COOKIE_MAX_AGE_S,
  })
  const h = await headers()
  const origin = h.get('origin') ?? `https://${h.get('x-forwarded-host') ?? h.get('host')}`
  const { data, error } = await (
    await createClient()
  ).auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(goPath(slug))}` },
  })
  if (error) logFailure('google', error)
  redirect(error || !data?.url ? `${goPath(slug)}?auth_error=google` : data.url)
}

/**
 * Asks for the coupon and goes to it; a second time gives the same one. Comes back only with a refusal, or with `null` when
 * another try may work.
 */
async function claim(supabase: Client, slug: string, claims: JwtPayload): Promise<Refusal | null> {
  const { error } = await supabase.rpc('issue_launch_coupon', { p_campaign_slug: slug })
  if (!error) {
    after(flushTelegram)
    refresh() // what is kept for «Back» knows no coupon yet
    redirect(couponPath(slug), 'replace')
  }
  const why = refusalState(error.message)
  if (why === 'signed_out') redirect(goPath(slug))
  if (why === 'not_found') return noCampaign(slug)
  if (why === null) logFailure('claim', error)
  if (why === null || why === 'not_eligible') {
    const { data, error: unread } = await supabase
      .from('profiles')
      .select('onboarded_at')
      .eq('id', claims.sub)
      .maybeSingle()
    if (unread) return null
    // «Последний шаг», or the form of a guest: a session lives on for an hour after its account has gone
    if (!data?.onboarded_at) redirect(goPath(slug))
    if (why === null) return null
  }
  const campaign = await readCampaign(slug)
  if (campaign === undefined) return null
  // «Closed» is too early, paused or over; open by now means that it has just started.
  const state = why === 'closed' ? couponViewState(null, campaign, new Date()) : why
  return state === 'issuing' ? null : refusal(state, slug, campaign, claims.email)
}

const NOT_FILLED: Record<string, LaunchField[]> = {
  name_required: ['first_name', 'last_name'],
  grade_required: ['grade'],
}

/** «Последний шаг»: signed in, but the form did not come through Google. Safe to send twice. */
export async function completeLaunchProfile(
  slug: string,
  _prev: LaunchFormState | null,
  form: FormData,
): Promise<LaunchFormState> {
  const values = launchProfileForm(form)
  if (!isSlug(slug)) return { values, refusal: await noCampaign(slug) }
  const parsed = LaunchProfileInput.safeParse(values)
  if (!parsed.success) return { values, error: launchProfileError(parsed.error) }

  const supabase = await createClient()
  const claims = await whoAsks(supabase)
  if (claims === undefined) return { values, retry: true }
  if (claims === null) redirect(goPath(slug))
  const [profile, campaign] = await Promise.all([
    supabase.from('profiles').select('onboarded_at').eq('id', claims.sub).maybeSingle(),
    readCampaign(slug),
  ])
  if (profile.error || campaign === undefined) return { values, retry: true }
  if (campaign === null) return { values, refusal: await noCampaign(slug) }

  if (!profile.data?.onboarded_at) {
    const { first_name, last_name, grade } = parsed.data
    const launch = {
      slug,
      first_name,
      last_name,
      grade,
      locale: await getLocale(),
      privacy_version: PRIVACY_VERSION,
    }
    const error = await onboardStudent(supabase, claims, launch, campaign.school_id)
    // Another tab or the reply that was lost: the account is ready.
    if (error && error.message !== 'already_onboarded') {
      const [field, ...more] = NOT_FILLED[error.message] ?? []
      const required = (name: LaunchField) => ({ key: 'launch.profile.errRequired', field: name })
      if (field) return { values, error: { ...required(field), ...(more.length > 0 && { more: more.map(required) }) } }
      if (error.message === 'rate_limited') return { values, refusal: await refusal('rate', slug, campaign) }
      if (['not_authenticated', 'profile_missing'].includes(error.message)) redirect(goPath(slug))
      logFailure('last_step', error)
      return { values, retry: true }
    }
  }

  const refused = await claim(supabase, slug, claims)
  if (!refused) return { values, retry: true }
  if (refused.state === 'not_started') {
    refresh()
    redirect(couponPath(slug), 'replace') // the countdown is there (docs/04 §3.8)
  }
  return { values, refusal: refused }
}

/** Behind `ClaimNow`: `claimNow.bind(null, slug)` is the action of its form. */
export async function claimNow(slug: string): Promise<ClaimResult> {
  if (!isSlug(slug)) return { retry: false, ...(await noCampaign(slug)) }
  const supabase = await createClient()
  const claims = await whoAsks(supabase)
  if (claims === undefined) return { retry: true }
  if (claims === null) redirect(goPath(slug))
  const refused = await claim(supabase, slug, claims)
  return refused ? { retry: false, ...refused } : { retry: true }
}
