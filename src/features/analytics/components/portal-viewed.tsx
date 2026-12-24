'use client'
import { useEffect } from 'react'
import { readSegment } from '@/features/auth/device'
import { trackClientEvent } from '../actions'

export const PORTAL_VIEWED_KEY = 'qadam:portal:viewed'

/** One anonymous portal_viewed { segment } per browser session (P1-S4, G3). */
export function PortalViewed() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(PORTAL_VIEWED_KEY)) return
      sessionStorage.setItem(PORTAL_VIEWED_KEY, '1')
      void trackClientEvent(
        'portal_viewed',
        { segment: readSegment() },
        window.matchMedia?.('(display-mode: standalone)').matches ?? false,
      )
    } catch {
      /* storage blocked: skip */
    }
  }, [])
  return null
}
