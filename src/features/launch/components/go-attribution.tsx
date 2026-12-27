'use client'
import { useEffect } from 'react'
import { forgetLastPerson } from '@/features/auth/device'
import { GO_KEY_PREFIX, TIME_TO_COUPON_MAX_MS, type EntrySource } from '../config'

/**
 * When and from where the visitor came to `/go/<slug>` first; the coupon card reads it once (docs/04 §3.8, §5.10). What the last
 * person has left on this phone goes, as on every page of somebody who is signed out.
 */
export function GoAttribution({ slug, src }: { slug: string; src: EntrySource }) {
  useEffect(() => {
    forgetLastPerson()
    const key = GO_KEY_PREFIX + slug
    try {
      const { t0 } = JSON.parse(window.localStorage.getItem(key) ?? '{}') as { t0?: unknown }
      if (typeof t0 === 'number' && Date.now() - t0 < TIME_TO_COUPON_MAX_MS) return
    } catch {
      /* not ours, or the storage is blocked */
    }
    try {
      window.localStorage.setItem(key, JSON.stringify({ src, t0: Date.now() }))
    } catch {
      /* the storage is blocked: this one coupon is not measured */
    }
  }, [slug, src])
  return null
}
