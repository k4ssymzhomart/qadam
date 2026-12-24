// Where people go after sign-in (docs/03 §5.13, P2 §5.5). Pure and client-safe.
import type { Database } from '@/lib/supabase/types'

export type Role = Database['public']['Enums']['app_role']

/** Roles a person may ask for; `school_admin` and `admin` are only ever given (complete_onboarding refuses them). */
export const selfServiceRoles = ['student', 'teacher', 'committee'] as const
export type SelfServiceRole = (typeof selfServiceRoles)[number]
export const isSelfServiceRole = (v: unknown): v is SelfServiceRole =>
  (selfServiceRoles as readonly unknown[]).includes(v)

const SITE = 'http://n'
/** An empty segment, a backslash or a control character. None of our routes has one, and `//` starts another host. */
const ODD_PATH = /\/\/|\\|[\u0000-\u001f]/

/**
 * The normalised same-origin path, or `/`. Browsers drop dot segments and tabs before they follow a link (`/..//evil.com`
 * is `//evil.com`), so what counts is the parsed address and not the text. /auth routes are refused: redirect loops.
 */
export function safeNext(v: unknown): string {
  if (typeof v !== 'string' || v.length > 512) return '/'
  if (!v.startsWith('/') || v.startsWith('//') || /[\\\u0000-\u001f]/.test(v)) return '/'
  let url: URL
  let path: string
  try {
    url = new URL(v, SITE)
    path = decodeURIComponent(url.pathname)
  } catch {
    return '/'
  }
  if (url.origin !== SITE || ODD_PATH.test(path) || /^\/auth(\/|$)/.test(path)) return '/'
  const next = url.pathname + url.search + url.hash
  return next.length > 512 ? '/' : next
}

/** The proxy names the page of a Server Action here, for `loginHref()`. */
export const PAGE_HEADER = 'x-qadam-page'

const HOME: Record<Role, string> = {
  student: '/home',
  teacher: '/teacher',
  school_admin: '/teacher',
  committee: '/committee',
  admin: '/admin',
}
export const roleHome = (v: { onboarded: boolean; role: Role }): string => (v.onboarded ? HOME[v.role] : '/onboarding')

export const onboardingHref = (role?: unknown): string =>
  isSelfServiceRole(role) ? `/onboarding?role=${role}` : '/onboarding'
