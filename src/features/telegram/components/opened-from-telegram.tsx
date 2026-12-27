'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { isStandalone } from '@/components/pwa/install-store'
import { trackClientEvent } from '@/features/analytics/actions'

/**
 * A button of the bot leads to a page with `?src=tg&nk=<kind>` (`appLink`). It is counted once, and then both leave the
 * address, without a new entry in the history: a reload, «back» or a shared link counts nothing. The layout holds it, so
 * that it also works for somebody who has to sign in first.
 */
export function OpenedFromTelegram() {
  const opened = useSearchParams().get('src') === 'tg'
  useEffect(() => {
    if (!opened) return
    // Not in the effect itself: the router of Next.js puts its own mark on this entry of the history first, and only
    // after that it learns of a changed address.
    const timer = setTimeout(() => {
      const url = new URL(window.location.href)
      if (url.searchParams.get('src') !== 'tg') return
      const kind = url.searchParams.get('nk')
      url.searchParams.delete('src')
      url.searchParams.delete('nk')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      // The server refuses what is no kind; a lost count is no error for the reader.
      if (kind)
        trackClientEvent('notification_opened', { channel: 'telegram', type: kind }, isStandalone()).catch(() => {})
    })
    return () => clearTimeout(timer)
  }, [opened])
  return null
}
