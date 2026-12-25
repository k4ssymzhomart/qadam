'use client'
import { useEffect, useRef } from 'react'
import { markNotificationsRead } from '@/features/notifications/actions'
import { recheckUnread } from '@/features/notifications/unread'

/**
 * Marks the rows on the screen as read. The page is not rendered again, so they keep their unread look for this visit
 * (P3-S22). A failure stays quiet: the dot remains, and the next visit marks them.
 */
export function MarkSeen({ ids }: { ids: string[] }) {
  const sent = useRef(new Set<string>())
  useEffect(() => {
    const fresh = ids.filter((id) => !sent.current.has(id))
    if (fresh.length === 0) return
    fresh.forEach((id) => sent.current.add(id))
    markNotificationsRead({ ids: fresh }).then(recheckUnread, () => {})
  }, [ids])
  return null
}
