'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent } from 'react'

/**
 * «Back» shows the page behind this one as it was left, so it does not know what was saved here since. It is read again as
 * soon as it is on the screen; without a connection it stays as it is, as in `RefreshOnReturn`.
 */
export function useRefreshBehind(on = true) {
  const router = useRouter()
  const moved = useEffectEvent((from: string) => {
    if (on && navigator.onLine && window.location.pathname !== from) router.refresh()
  })
  useEffect(() => {
    const { pathname } = window.location
    const listener = () => moved(pathname)
    window.addEventListener('popstate', listener)
    // Later, because the router hears of «back» first, and this page is gone before the event comes to its own listener
    return () => void setTimeout(() => window.removeEventListener('popstate', listener))
  }, [])
}
