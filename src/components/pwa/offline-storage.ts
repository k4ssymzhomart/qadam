// Device-only copies that the static offline page can show (docs/03 §11.4). Sign-out clears them all (§5.14, P2).
export const OFFLINE_PREFIX = 'qadam:'

/** `qadam:qr:v1` = { payload, display_name, qr_svg, saved_at } (written by /me/qr, P3). */
export const qrKey = () => 'qadam:qr:v1'

/** `qadam:coupon:v1:<slug>` = the coupon card (written by /me/coupon, P6). */
export const couponKey = (slug: string) => `qadam:coupon:v1:${slug}`

/**
 * Removes every `qadam:` key from localStorage and sessionStorage (US-AUTH-12). `qadam-pref:*` keys are device
 * preferences and stay; the sign-in screens also keep what belongs to the visit that is going on (`forgetLastPerson`).
 */
export function clearOfflineCaches({ keepPrefixes = [] }: { keepPrefixes?: string[] } = {}): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[name]
      const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? '')
      for (const key of keys)
        if (key.startsWith(OFFLINE_PREFIX) && !keepPrefixes.some((p) => key.startsWith(p))) storage.removeItem(key)
    } catch {
      /* the browser blocks this storage: nothing was saved in it */
    }
  }
}
