import { isRegistrationQr, parseCouponCode, type ParsedCode } from '@/features/launch/parse-code'

export type ScanPayload =
  /** `token` is the whole `qadam:p:…` text: `mark_attendance` takes it as it is */
  { type: 'participant'; token: string } | { type: 'coupon'; code: ParsedCode } | { type: 'registration' }

const PARTICIPANT = /^qadam:p:[A-Za-z0-9_-]{22}$/

/** Which of our QR codes a text is, or `null` for anything else (docs/03 §17.5). Runs before any network call. */
export function parseScanPayload(text: string): ScanPayload | null {
  const s = text.trim()
  if (PARTICIPANT.test(s)) return { type: 'participant', token: s }
  const code = parseCouponCode(s)
  if (code) return { type: 'coupon', code }
  return isRegistrationQr(s) ? { type: 'registration' } : null
}
