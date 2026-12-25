'use client'
import { useEffect } from 'react'
import { qrKey } from '@/components/pwa/offline-storage'

type QrOfflineCacheProps = { payload: string; displayName: string; svg: string }

/** Keeps the QR on this phone, for the offline page (docs/03 §11.4). Signing out removes it. */
export function QrOfflineCache({ payload, displayName, svg }: QrOfflineCacheProps) {
  useEffect(() => {
    const saved = { payload, display_name: displayName, qr_svg: svg, saved_at: new Date().toISOString() }
    try {
      window.localStorage.setItem(qrKey(), JSON.stringify(saved))
    } catch {
      /* the browser blocks storage: the page works, only not offline */
    }
  }, [payload, displayName, svg])
  return null
}
