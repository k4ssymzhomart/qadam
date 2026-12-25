import { useEffect, useEffectEvent, useLayoutEffect } from 'react'

// Next.js puts the page back where it was only while it still has its own copy of the list. Joining on the detail page
// makes that copy stale, and the list then came back at its top. Lives between two mounts of the feed.
let left = { address: '', y: 0 }
let returned = false
let listening = false

/** Back from an action to the card it was opened from, also after joining. A tap on the tab starts at the top. */
export function useKeepPlace(address: string) {
  const restore = useEffectEvent(() => {
    if (returned && left.address === address && window.scrollY < left.y) window.scrollTo(0, left.y)
    returned = false
  })
  useLayoutEffect(() => {
    restore()
    if (!listening) {
      listening = true
      window.addEventListener('popstate', () => {
        returned = window.location.pathname === '/volunteer'
      })
    }
    return () => {
      returned = false // Back between two filters, not to this page
    }
  }, [])

  useEffect(() => {
    const keep = () => {
      left = { address, y: window.scrollY }
    }
    keep()
    window.addEventListener('scroll', keep, { passive: true })
    return () => window.removeEventListener('scroll', keep)
  }, [address])
}
