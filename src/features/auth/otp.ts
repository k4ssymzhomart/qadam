// Auth answers `otp_expired` for a wrong code and for an old one; the code's age tells them apart (P2-S3).
import { authError } from '@/lib/errors'

export const OTP_LIFETIME_MS = 60 * 60_000 // supabase/config.jsonc › auth.email.otp_expiry

export const otpErrorKey = (code: string | undefined, sentAt: number, now = Date.now()): string =>
  code === 'otp_expired' && now - sentAt < OTP_LIFETIME_MS ? 'auth.wrongCode' : authError({ code }).key
