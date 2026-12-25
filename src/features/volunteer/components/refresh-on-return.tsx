'use client'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const AT_MOST_EVERY = 60_000

/**
 * Places go while the tab waits in the background: whoever comes back sees the page as it is now, at most once a
 * minute. Offline the page stays as it was, because a refresh would replace it with the browser's error page.
 */
export function RefreshOnReturn() {
  const router = useRouter()
  useEffect(() => {
    let last = Date.now()
    const onReturn = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < AT_MOST_EVERY) return
      last = Date.now()
      router.refresh()
    }
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('pageshow', onReturn) // out of the back/forward cache
    return () => {
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('pageshow', onReturn)
    }
  }, [router])
  return null
}
