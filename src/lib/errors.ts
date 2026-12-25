// docs/03 §3.8: DB and Auth errors → i18n keys. Never surface raw messages (they may carry PII).
import type { AuthError, PostgrestError } from '@supabase/supabase-js'
import { DB_ERROR_KEYS } from './error-keys'

export type AppError = { key: string; field?: string }
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: AppError }

export function dbError(e: Pick<PostgrestError, 'code' | 'message'>): AppError {
  if (DB_ERROR_KEYS.has(e.message)) return { key: `errors.${e.message}` }
  if (e.code === '42501') return { key: 'errors.forbidden' }
  if (e.code === 'PT429') return { key: 'errors.rate_limited' }
  return { key: 'errors.generic' } // log e.code + e.message server-side, never PII
}

export function authError(e: Pick<AuthError, 'code'>): AppError {
  return { key: `auth.errors.${e.code ?? 'generic'}` } // over_email_send_rate_limit, otp_expired, flow_state_not_found …
}
