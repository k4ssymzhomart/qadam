'use client'
import { useEffect } from 'react'
import { trackClientEvent } from '../actions'

export const PORTAL_VIEWED_KEY = 'qadam:portal:viewed'
export const PORTAL_ROLE_KEY = 'qadam:portal:role'

/** One anonymous portal_viewed { segment } per browser session (P1-S4, G3). */
export function PortalViewed() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(PORTAL_VIEWED_KEY)) return
      sessionStorage.setItem(PORTAL_VIEWED_KEY, '1')
      const stored = localStorage.getItem(PORTAL_ROLE_KEY)
      const segment = stored === 'teacher' || stored === 'committee' ? stored : 'student'
      void trackClientEvent(
        'portal_viewed',
        { segment },
        window.matchMedia?.('(display-mode: standalone)').matches ?? false,
      )
    } catch {
      /* storage blocked: skip */
    }
  }, [])
  return null
}
