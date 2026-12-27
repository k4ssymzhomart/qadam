// What a campaign and a coupon are right now, in words for the screens (docs/04 §4.5, §5.1). Only advice: the database decides
// each time a coupon is issued or redeemed. `now` is always the server's time, never the clock of the phone.
import type { Database } from '@/lib/supabase/types'

type Enums = Database['public']['Enums']

/** The columns of `campaigns` that decide; a row can be passed as it is */
export type CampaignWindow = {
  status: Enums['campaign_status']
  registration_starts_at: string | null
  registration_ends_at: string | null
  redeem_ends_at: string | null
  issuance_paused: boolean
  max_coupons: number | null
  issued_count: number
}

export type CampaignState =
  'not_found' | 'stopped' | 'not_started' | 'open' | 'paused' | 'out_of_stock' | 'issuing_ended'

// A time that is not set is no limit, as in SQL
const before = (now: Date, time: string | null) => time !== null && now.getTime() < Date.parse(time)
const reached = (now: Date, time: string | null) => time !== null && now.getTime() >= Date.parse(time)

/** docs/04 §5.1, in this order; `campaign_live_stats.state` says the same */
export function deriveCampaignState(campaign: CampaignWindow | null, now: Date): CampaignState {
  if (!campaign || campaign.status === 'draft') return 'not_found'
  if (campaign.status === 'closed') return 'stopped'
  if (before(now, campaign.registration_starts_at)) return 'not_started'
  if (reached(now, campaign.registration_ends_at)) return 'issuing_ended'
  if (campaign.issuance_paused) return 'paused'
  if (campaign.max_coupons !== null && campaign.issued_count >= campaign.max_coupons) return 'out_of_stock'
  return 'open'
}

/** `/go` has its form: the coupon comes at once, or by itself when issuing begins or goes on (docs/04 §4.2) */
export const takesSignUps = (state: CampaignState): state is 'open' | 'not_started' | 'paused' =>
  state === 'open' || state === 'not_started' || state === 'paused'

export type CouponView =
  | 'redeemed'
  | 'void'
  | 'ended'
  | 'active'
  | 'not_started'
  | 'issuing'
  | 'out_of_stock'
  | 'paused'
  | 'issuing_ended'
  | 'not_found'

/** The state of `/me/coupon`. Refusals of the database are no part of it: `refusalState`. */
export function couponViewState(
  coupon: { status: Enums['coupon_status'] } | null,
  campaign: CampaignWindow | null,
  serverNow: Date,
): CouponView {
  if (coupon) {
    if (coupon.status !== 'active') return coupon.status
    return campaign && reached(serverNow, campaign.redeem_ends_at) ? 'ended' : 'active'
  }
  const state = deriveCampaignState(campaign, serverNow)
  if (state === 'open') return 'issuing'
  return state === 'stopped' ? 'issuing_ended' : state
}

/**
 * Why a coupon was refused (docs/04 §4.5, §5.5). `closed` only says that the campaign does not issue at this moment: read it
 * again, `deriveCampaignState` knows whether it is too early, paused or over. `signed_out` leads back to `/go`.
 */
export type CouponRefusal =
  | 'not_eligible'
  | 'duplicate'
  | 'blocked'
  | 'confirm'
  | 'telegram'
  | 'rate'
  | 'out_of_stock'
  | 'not_found'
  | 'closed'
  | 'signed_out'

const REFUSALS = new Map<string, CouponRefusal>([
  ['not_eligible', 'not_eligible'],
  ['duplicate_identity', 'duplicate'],
  ['email_domain_blocked', 'blocked'],
  ['account_not_confirmed', 'confirm'],
  ['telegram_required', 'telegram'],
  ['rate_limited', 'rate'],
  ['out_of_stock', 'out_of_stock'],
  ['campaign_not_found', 'not_found'],
  ['campaign_closed', 'closed'],
  ['not_authenticated', 'signed_out'],
])

/** The key as the database raises it, or as `dbError` names it (`errors.<key>`); `null` when it is no refusal of a coupon */
export const refusalState = (key: string): CouponRefusal | null => REFUSALS.get(key.replace(/^errors\./, '')) ?? null
