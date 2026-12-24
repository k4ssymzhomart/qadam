// Where people go after sign-in (docs/03 §5.13, P2 §5.5). Pure and client-safe.
import type { Database } from '@/lib/supabase/types'

export type Role = Database['public']['Enums']['app_role']

/** Roles a person may ask for; `school_admin` and `admin` are only ever given (complete_onboarding refuses them). */
export const selfServiceRoles = ['student', 'teacher', 'committee'] as const
export type SelfServiceRole = (typeof selfServiceRoles)[number]
export const isSelfServiceRole = (v: unknown): v is SelfServiceRole =>
  (selfServiceRoles as readonly unknown[]).includes(v)

/** A same-origin path or `/`. Never a protocol-relative URL, a backslash trick or an /auth route (redirect loops). */
export function safeNext(v: unknown): string {
  if (typeof v !== 'string' || v.length > 512) return '/'
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\') || /[\u0000-\u001f]/.test(v)) return '/'
  if (v === '/auth' || v.startsWith('/auth/')) return '/'
  return v
}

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
