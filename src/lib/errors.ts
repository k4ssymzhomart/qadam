// docs/03 §3.8: DB and Auth errors → i18n keys. Never surface raw messages (they may carry PII).
import type { AuthError, PostgrestError } from '@supabase/supabase-js'
import { DB_ERROR_KEYS } from './error-keys'

/** `values` fill the copy: «Мест не меньше, чем уже записалось: {n}» */
export type AppError = { key: string; field?: string; values?: Record<string, string> }
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: AppError }

export function dbError(e: Pick<PostgrestError, 'code' | 'message'>): AppError {
  if (DB_ERROR_KEYS.has(e.message)) return { key: `errors.${e.message}` }
  if (e.code === '42501') return { key: 'errors.forbidden' }
  if (e.code === 'PT429') return { key: 'errors.rate_limited' }
  return { key: 'errors.generic' } // log e.code + e.message server-side, never PII
}

// Auth codes with copy under `auth.errors.<code>`; the last six are ours (the routes under /auth, startGoogle, sign-out, the
// 72-byte rule of a new password).
const AUTH_ERROR_KEYS = new Set<string>([
  'invalid_credentials',
  'email_not_confirmed',
  'otp_expired',
  'over_email_send_rate_limit',
  'over_request_rate_limit',
  'email_address_invalid',
  'weak_password',
  'same_password',
  'flow_state_not_found',
  'user_banned',
  'access_denied',
  'confirm_link',
  'oauth_start',
  'auth_callback',
  'sign_out_partial',
  'password_too_long',
])

/** Sign-in started in one browser and finished in another: no verifier cookie, or its flow state is gone (P2 C13). */
export const isOtherBrowser = (code: string | undefined): boolean =>
  ['pkce_code_verifier_not_found', 'flow_state_not_found', 'flow_state_expired', 'bad_code_verifier'].includes(
    code ?? '',
  )

/** Also takes `/login?error=<code>` from the URL, so anything unknown becomes the generic copy. */
export function authError(e: { code?: AuthError['code'] }): AppError {
  if (isOtherBrowser(e.code)) return { key: 'auth.errors.flow_state_not_found' }
  return { key: `auth.errors.${e.code && AUTH_ERROR_KEYS.has(e.code) ? e.code : 'generic'}` }
}
