// Device-only copies that the static offline page can show (docs/03 §11.4). Sign-out clears them all (§5.14, P2).
export const OFFLINE_PREFIX = 'qadam:'

/** `qadam:qr:v1` = { payload, display_name, qr_svg, saved_at } (written by /me/qr, P3). */
export const qrKey = () => 'qadam:qr:v1'

/** `qadam:coupon:v1:<slug>` = the coupon card (written by /me/coupon, P6). */
export const couponKey = (slug: string) => `qadam:coupon:v1:${slug}`

/** Removes every `qadam:` key from localStorage. */
export function clearOfflineCaches(storage: Storage = window.localStorage): void {
  const keys: string[] = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(OFFLINE_PREFIX)) keys.push(key)
  }
  for (const key of keys) storage.removeItem(key)
}
