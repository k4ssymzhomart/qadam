// The copy of a coupon that `CouponCard` leaves on the phone. `public/offline.html` reads the same one with its own script.
import { COUPON_CACHE_PREFIX } from './config'
import type { SavedCoupon } from './types'

/** `null` also for a coupon that was used or void when it was saved: its copy has no code any more. */
export function parseSavedCoupon(raw: string | null): SavedCoupon | null {
  try {
    const copy = JSON.parse(raw ?? 'null') as SavedCoupon | null
    const texts = [copy?.short_code, copy?.prize_label, copy?.redeem_location, copy?.holder?.first_name, copy?.saved_at]
    const good = copy?.status === 'active' && texts.every((text) => typeof text === 'string')
    return good && copy.qr_svg.startsWith('<svg') ? copy : null
  } catch {
    return null // something else is in this place
  }
}

/**
 * The copy of this campaign, without a slug the one that was saved last, as text: a stable snapshot for
 * `useSyncExternalStore`.
 */
export function readSavedCoupon(slug: string | null): string | null {
  try {
    const { localStorage } = window
    const keys = slug
      ? [COUPON_CACHE_PREFIX + slug]
      : Object.keys(localStorage).filter((key) => key.startsWith(COUPON_CACHE_PREFIX))
    let newest: string | null = null
    for (const key of keys) {
      const raw = localStorage.getItem(key)
      const copy = parseSavedCoupon(raw)
      if (copy && copy.saved_at > (parseSavedCoupon(newest)?.saved_at ?? '')) newest = raw
    }
    return newest
  } catch {
    return null // storage is blocked
  }
}
