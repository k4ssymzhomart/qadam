// What sign-in and onboarding keep on the device. `qadam:` keys go with sign-out, `qadam-pref:` keys stay (C15).
// Every access is guarded: a browser that blocks storage only loses the convenience.
import { clearOfflineCaches } from '@/components/pwa/offline-storage'
import { isSelfServiceRole, safeNext, type SelfServiceRole } from '@/lib/auth/routes'

type Area = 'localStorage' | 'sessionStorage'
const get = (area: Area, key: string): string | null => {
  try {
    return window[area].getItem(key)
  } catch {
    return null
  }
}
const set = (area: Area, key: string, value: string | null) => {
  try {
    if (value === null) window[area].removeItem(key)
    else window[area].setItem(key, value)
  } catch {
    /* storage blocked */
  }
}

const SEGMENT = 'qadam-pref:segment'
const SEGMENT_P1 = 'qadam:portal:role'

/** The last role picked on the portal; the first read moves P1's key. */
export function readSegment(): SelfServiceRole {
  const old = get('localStorage', SEGMENT_P1)
  if (old !== null) {
    if (isSelfServiceRole(old)) set('localStorage', SEGMENT, old)
    set('localStorage', SEGMENT_P1, null)
  }
  const value = get('localStorage', SEGMENT)
  return isSelfServiceRole(value) ? value : 'student'
}
export const saveSegment = (role: SelfServiceRole) => set('localStorage', SEGMENT, role)

let typedEmail = ''
/** From «Забыли пароль?» on the portal to the reset form: only in this page's memory, never in a URL or in storage. */
export const handOverEmail = (email: string): void => {
  typedEmail = email
}
export const handedOverEmail = () => typedEmail

const INVITE = 'qadam:invite:v1'
const INVITE_TTL_MS = 30 * 60_000

/** From `/signup` to onboarding step 1, across the sign-in redirect. Never in a URL. */
export const saveInvite = (code: string, now = Date.now()) =>
  set('localStorage', INVITE, JSON.stringify({ code, savedAt: now }))
export const clearInvite = () => set('localStorage', INVITE, null)
export function readInvite(now = Date.now()): string {
  const raw = get('localStorage', INVITE)
  if (!raw) return ''
  try {
    const { code, savedAt } = JSON.parse(raw) as { code?: unknown; savedAt?: unknown }
    if (typeof code === 'string' && typeof savedAt === 'number' && now - savedAt < INVITE_TTL_MS) return code
  } catch {
    /* not ours */
  }
  clearInvite()
  return ''
}

const NEXT = 'qadam:next'
/** The page that asked for a sign-in, kept through onboarding. */
export const rememberNext = (next: string) => set('sessionStorage', NEXT, next)
export function takeNext(): string {
  const next = safeNext(get('sessionStorage', NEXT))
  set('sessionStorage', NEXT, null)
  return /^\/($|onboarding|login|signup)/.test(next) ? '/home' : next
}

const METHOD = 'qadam:auth_method'
const SOURCE = 'qadam:signup_src'
export const rememberMethod = (method: 'google' | 'email_code' | 'password') => set('sessionStorage', METHOD, method)
export const rememberSource = (source: 'showcase' | 'invite') => set('sessionStorage', SOURCE, source)
/** Analytics only; completeOnboarding validates both and falls back. */
export const readSignupHint = () => ({
  method: get('sessionStorage', METHOD) ?? undefined,
  source: get('sessionStorage', SOURCE) ?? undefined,
})

/** Of the visit that is going on, whoever it is: its campaign, trip to Google, invite code, look at the portal, way back and origin */
const THIS_VISIT = ['qadam:go:', 'qadam:google_started_at', 'qadam:invite:', 'qadam:portal:', NEXT, SOURCE]
/** The cookie of a session, which scripts may read (`@supabase/ssr`); the one of a sign-in with Google ends otherwise. */
const SESSION = /(?:^|; )sb-[^=;]+-auth-token(?:\.\d+)?=/
/**
 * For the screens of somebody who is signed out (`/`, `/login`, `/signup`), before they remember anything themselves: what
 * the last person has left on this device goes (US-PRIV-07). After a sign-in in another tab the browser can show such a
 * screen once more, without asking the server: then nothing goes.
 */
export function forgetLastPerson(): void {
  if (!SESSION.test(document.cookie)) clearOfflineCaches({ keepPrefixes: THIS_VISIT })
}

const OWNER = 'qadam:owner'
/**
 * For everything behind a sign-in: a link from a letter signs somebody in without one of those screens. How this person
 * has signed in stays too, onboarding still asks for it.
 */
export function claimDevice(viewerId: string): void {
  if (get('localStorage', OWNER) === viewerId) return
  clearOfflineCaches({ keepPrefixes: [...THIS_VISIT, METHOD] })
  set('localStorage', OWNER, viewerId)
}
