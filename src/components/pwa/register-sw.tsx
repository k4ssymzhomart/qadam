'use client'
import { useEffect } from 'react'

/** Registers public/sw.js in production only (docs/03 §11.3). */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      /* the app works without it */
    })
  }, [])
  return null
}
