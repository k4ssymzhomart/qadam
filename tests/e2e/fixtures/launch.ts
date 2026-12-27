// The way of a student to the buffet (P6 §9), on the local stack only: Google, which no test signs in at, the browsers that
// Google refuses, a network that loses what it carries, and what a phone keeps. Campaigns come from `campaigns.ts`, people
// with a school of their own from `moderation.ts`, a phone that is signed in without the form from `scan.ts`.
import type { BrowserContext, Locator, Page, Response, Route } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { BASE_URL } from '../helpers'
import { createCampaign, type CampaignOptions } from './campaigns'
import { dropCommittee } from './committee'
import { letterTo } from './mail'
import { createSchool, join } from './moderation'
import { dropBuffet } from './scan'
import { createConfirmedUser, service, type TestUser } from './users'

// People -----------------------------------------------------------------------------------------------------------

/** A hall: a campaign that runs, and a student of its school who has an account and no coupon yet. */
export async function openHall(options: CampaignOptions = {}) {
  const school = await createSchool()
  const [campaign, student] = await Promise.all([createCampaign({ school_id: school, ...options }), join(school)])
  return { school, campaign, student }
}

const newcomers: string[] = []
/** Somebody whom Google knows and this app does not: no name, no class, no school. They join BINOM, which is active. */
export async function createNewcomer(): Promise<TestUser> {
  const user = await createConfirmedUser()
  newcomers.push(user.id)
  return user
}

/** What onboarding has written about this person */
export async function profileOf({ id }: Pick<TestUser, 'id'>) {
  const { data, error } = await service
    .from('profiles')
    .select(
      'role, school_id, grade, school_verified_via, onboarded_at, committee_visible, own:profile_private!profile_private_user_id_fkey!inner(first_name, last_name, author_display_default)',
    )
    .eq('id', id)
    .single()
  if (error) throw error
  const { own, ...profile } = data
  return { ...profile, ...own }
}

/** In `afterEach`. A page that still asks and the clean-up could wait for each other's rows, so the pages go first. */
export async function dropLaunch(context: BrowserContext) {
  await Promise.all(context.pages().map((page) => page.close()))
  await dropBuffet() // campaigns, then schools with everybody in them
  await dropCommittee()
  for (const id of newcomers.splice(0)) {
    const { error } = await service.auth.admin.deleteUser(id)
    if (error) throw error
  }
}

// Google -----------------------------------------------------------------------------------------------------------

const LAUNCH_COOKIE = 'qadam_launch'

/**
 * The code that Auth gives a browser on its way back from Google. A letter stands in for Google: it is the same code, for the
 * same proof (PKCE) that this browser has sent.
 */
async function codeFor(context: BrowserContext, { email }: TestUser, asked: URL): Promise<string> {
  const auth = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`
  const headers = { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, 'content-type': 'application/json' }
  const [code_challenge, code_challenge_method] = ['code_challenge', 'code_challenge_method'].map((name) =>
    asked.searchParams.get(name),
  )
  const body = JSON.stringify({ email, create_user: false, code_challenge, code_challenge_method })
  const sent = await fetch(`${auth}/otp`, { method: 'POST', headers, body })
  if (!sent.ok) throw new Error(`otp: ${sent.status}`)
  const { link } = await letterTo(context.request, email)
  const query = new URLSearchParams({
    token: new URL(link).searchParams.get('token_hash')!,
    type: 'magiclink',
    redirect_to: BASE_URL,
  })
  const back = await fetch(`${auth}/verify?${query}`, { headers, redirect: 'manual' })
  const code = new URL(back.headers.get('location')!).searchParams.get('code')
  if (!code) throw new Error(`verify: ${back.status}`)
  return code
}

type Answer =
  /** Signs this person in; `meanwhile` happens while they are there */
  | { person: TestUser; meanwhile?: () => Promise<unknown> }
  /** «Отмена» */
  | 'cancelled'
  /** An answer after more than five minutes */
  | 'late'
  /** «403: disallowed_useragent», a page that leads nowhere */
  | 'refused'

/** Where Auth sends a sign-in that has run out: it no longer knows its page */
export const LATE_RETURN =
  '/?error=invalid_request&error_code=bad_oauth_state&error_description=OAuth+state+has+expired'

/**
 * Google as this app meets it: people are sent there and come back as `answer` says, through the real `/auth/callback`. Gives
 * every address that they were sent to.
 */
export async function meetGoogle(context: BrowserContext, answer: Answer): Promise<URL[]> {
  const visits: URL[] = []
  let sent: Response | undefined
  context.on('response', (response) => {
    if (response.request().method() === 'POST' && new URL(response.url()).pathname.startsWith('/go/')) sent = response
  })

  // WebKit drops a «Secure» cookie of http://localhost, which is what a production build is here. Behind https it keeps it.
  const keepLaunchCookie = async () => {
    const jar = await context.cookies(BASE_URL)
    if (!sent || jar.some(({ name }) => name === LAUNCH_COOKIE)) return // `sent` is missing when Google is asked for on /login
    const value = await launchCookieOf(sent)
    if (value) await context.addCookies([{ name: LAUNCH_COOKIE, value: value.split(';')[0]!, url: BASE_URL }])
  }

  await context.route('**/auth/v1/authorize?**', async (route: Route) => {
    const asked = new URL(route.request().url())
    visits.push(asked)
    const show = (body: string) => route.fulfill({ contentType: 'text/html', body: `<title>Google</title>${body}` })
    if (answer === 'refused') return show('<h1>403: disallowed_useragent</h1>')

    const back = new URL(asked.searchParams.get('redirect_to')!)
    await keepLaunchCookie()
    if (answer === 'late') return show(`<script>location.replace(${JSON.stringify(BASE_URL + LATE_RETURN)})</script>`)
    if (answer === 'cancelled') back.searchParams.set('error', 'access_denied')
    else {
      back.searchParams.set('code', await codeFor(context, answer.person, asked))
      await answer.meanwhile?.()
    }
    // This hop is made here: a production build leads on to https, as behind the proxy of its host
    const hop = await context.request.get(back.href, { maxRedirects: 0 })
    const { pathname, search } = new URL(hop.headers().location!)
    return show(`<script>location.replace(${JSON.stringify(BASE_URL + pathname + search)})</script>`)
  })
  return visits
}

/** `<value>; Path=/; …` as the answer to the form sets it, or nothing */
export async function launchCookieOf(response: Response): Promise<string | undefined> {
  const headers = await response.headersArray()
  const set = headers.filter(({ name }) => name.toLowerCase() === 'set-cookie').map(({ value }) => value)
  return set.find((value) => value.startsWith(`${LAUNCH_COOKIE}=`))?.slice(LAUNCH_COOKIE.length + 1)
}

// Browsers ---------------------------------------------------------------------------------------------------------

const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'

/** Browsers inside other apps (docs/04 §3.6, §8.2): Google does not sign anybody in there. `app`: as the sheet calls it. */
export const IN_APP: readonly { app: string; os: 'Android' | 'iPhone'; userAgent: string }[] = [
  { app: 'Instagram', os: 'Android', userAgent: `${ANDROID} Instagram 352.1.0.41.100 Android (34/14; 450dpi; ru_RU)` },
  { app: 'Instagram', os: 'iPhone', userAgent: `${IPHONE} Instagram 334.0.4.32.98 (iPhone14,5; iOS 17_5; ru_RU; ru)` },
  { app: 'Facebook', os: 'iPhone', userAgent: `${IPHONE} [FBAN/FBIOS;FBAV/481.0.0.42.103;FBDV/iPhone14,5;FBSV/17.5]` },
  { app: 'TikTok', os: 'iPhone', userAgent: `${IPHONE} musical_ly_36.5.0 JsSdk/2.0 BytedanceWebview/d8a21c6` },
  { app: 'Telegram', os: 'Android', userAgent: `${ANDROID} Telegram-Android/11.2.2 (Samsung SM-A546E; Android 14)` },
  { app: 'этого приложения', os: 'Android', userAgent: ANDROID }, // a WebView that does not say whose it is
]

/** The browsers of a phone itself, and the Safari that iPhone apps open their links in (§9) */
export const ON_ITS_OWN: Readonly<Record<string, string>> = {
  'Chrome on Android':
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
  'Samsung Internet':
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  'Safari, also inside an app': `${IPHONE.replace('Mobile/', 'Version/17.5 Mobile/')} Safari/604.1`,
  'Chrome on an iPhone': `${IPHONE.replace('Mobile/', 'CriOS/129.0.6668.69 Mobile/')} Safari/604.1`,
}

// The network ------------------------------------------------------------------------------------------------------

type Way =
  /** Nobody answers until `release()` */
  | 'hangs'
  /** There is no network, and the server never hears of it */
  | 'breaks'
  /** The server has done it, and its answer gets lost */
  | 'loses'
/**
 * What this page posts to `/go`, counted. The first posts go these ways, one after the other, and all others pass. Needs
 * `serviceWorkers: 'block'`.
 */
export async function watchPosts(page: Page, ...ways: Way[]) {
  const net = { count: 0, release: () => {} }
  const released = new Promise<void>((resolve) => (net.release = resolve))
  await page.route('**/go/**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const way = ways[net.count++]
    if (way === 'breaks') return route.abort('internetdisconnected')
    if (way === 'loses') {
      await route.fetch({ maxRedirects: 0 })
      return route.abort('connectionreset')
    }
    if (way === 'hangs') await released
    return route.fallback()
  })
  return net
}

/** The service worker answers only pages that it controls: from the second load on. */
export async function underServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
}

// The phone --------------------------------------------------------------------------------------------------------

/** docs/03 §11.4 */
type Saved = {
  token: string
  short_code: string
  redeem_ends_at: string | null
  holder: { first_name: string; grade: number | null }
  status: string
  qr_svg: string
}
/** The coupons that this phone keeps for a place without network, by the campaign */
export const savedCoupons = (page: Page): Promise<Record<string, Saved>> =>
  page.evaluate(() => {
    const prefix = 'qadam:coupon:v1:'
    const mine = Object.entries(localStorage).filter(([key]) => key.startsWith(prefix))
    return Object.fromEntries(mine.map(([key, copy]) => [key.slice(prefix.length), JSON.parse(copy as string)]))
  })

let reader: Promise<unknown> | undefined
/** What the camera of a volunteer reads from this part of the screen */
export async function codesOn(part: Locator): Promise<string[]> {
  reader ??= readFile('public/vendor/zxing/3.1.9/zxing_reader.wasm').then((file) =>
    prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(file).buffer }, fireImmediately: true }),
  )
  await reader
  const picture = await part.screenshot()
  return (await readBarcodes(new Uint8Array(picture), { formats: ['QRCode'] })).map(({ text }) => text)
}
