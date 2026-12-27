// docs/04 §5.9: what `redeem_coupon` answers and which screen the volunteer sees for it. Client-safe, no dependency.
import { isRegistrationQr, parseCouponCode } from './parse-code'

export type ScanResult = 'redeemed' | 'already_used' | 'invalid' | 'not_authorized' | 'campaign_closed'
export type ScanReason =
  | 'unknown_code' // with invalid
  | 'void'
  | 'no_grant' // with not_authorized
  | 'wrong_campaign'
  | 'self_redeem'
  | 'stopped' // with campaign_closed
  | 'not_started'
  | 'ended'

/** `supabase.rpc('redeem_coupon', { p_token })` returns `RedeemRow[]` */
export interface RedeemRow {
  result: ScanResult
  reason: ScanReason | null
  /** ISO; rendered in Asia/Almaty */
  redeemed_at: string | null
  seconds_since_redeemed: number | null
  redeemed_by_me: boolean
  /** Display name of the redeeming coordinator («Тимур А.») */
  redeemed_by_name: string | null
  /** Green screens only */
  holder_first_name: string | null
  holder_grade: number | null
  campaign_title: string | null
  campaign_id: string | null
  is_test: boolean
  /** `coupon_scans.id` for `report_scan_latency` */
  scan_ref: number
}

export type ResultScreen =
  'valid' | 'givenByYou' | 'used' | 'unknown' | 'registrationQr' | 'void' | 'closed' | 'noAccess' | 'slowDown'

export function screenFor(r: RedeemRow): ResultScreen {
  switch (r.result) {
    case 'redeemed':
      return 'valid'
    case 'already_used':
      return r.redeemed_by_me && (r.seconds_since_redeemed ?? 999) < 60 ? 'givenByYou' : 'used'
    case 'invalid':
      return r.reason === 'void' ? 'void' : 'unknown'
    case 'campaign_closed':
      return 'closed'
    case 'not_authorized':
      return 'noAccess'
  }
}
// An RPC error with message 'rate_limited' → 'slowDown' (`redeemWithRetry` answers `rateLimited`).

/**
 * What a decoded frame or a typed code asks for: a value for `redeem_coupon`, or a screen that needs no server.
 * `value` is the same for every way to write one coupon, so it is also what «handled a moment ago» is compared by.
 */
export type ScanText = { value: string } | { screen: Extract<ResultScreen, 'unknown' | 'registrationQr'> }

export function readScan(text: string): ScanText {
  const code = parseCouponCode(text)
  if (code) return { value: code.value }
  return { screen: isRegistrationQr(text) ? 'registrationQr' : 'unknown' }
}
