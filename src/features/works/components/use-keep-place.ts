import { useEffect, useEffectEvent, useLayoutEffect } from 'react'

// Next.js puts a list back where it was only while it still has its own copy of it. An action on the page of a work makes
// that copy stale, and the list then came back at its top (as in the feed of volunteering). Lives between two mounts.
let left = { address: '', y: 0 }
let returned = false
let listening = false

const pathOf = (address: string) => address.split('?')[0]

/** Back from a work to the card it was opened from. A tap on the tab of the app starts at the top. */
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
        returned = window.location.pathname === pathOf(left.address)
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
