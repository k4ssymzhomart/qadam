'use client'
import { useEffect } from 'react'
import { pingActivity } from '../actions'
import { almatyDay, shouldPing } from '../activity'

export const ACTIVITY_KEY = 'qadam:activity:v1'

/** Calls pingActivity once per Almaty day per browser (P1 §5.6 item 11). P2 mounts it in the (app) layout. */
export function ActivityPing() {
  useEffect(() => {
    try {
      const today = almatyDay()
      if (!shouldPing(localStorage.getItem(ACTIVITY_KEY), today)) return
      localStorage.setItem(ACTIVITY_KEY, today)
      // Safari reports the question as an error of the page when somebody leaves before the answer
      void pingActivity(window.matchMedia?.('(display-mode: standalone)').matches ?? false).catch(() => {})
    } catch {
      /* storage blocked: skip */
    }
  }, [])
  return null
}
