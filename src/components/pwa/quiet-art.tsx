'use client'
import { useEffect } from 'react'

const isArt = (target: EventTarget | null): target is HTMLImageElement =>
  target instanceof HTMLImageElement && target.getAttribute('src')?.startsWith('/art/') === true

/**
 * The decorative pictures (`Art`) load when a sheet or a step opens, also once the connection is gone. Then their place
 * stays empty: the browser's sign for a broken picture would look like a fault of the page.
 */
export function QuietArt() {
  useEffect(() => {
    // Neither event bubbles, so they are caught on their way down
    const settled = ({ target, type }: Event) => {
      if (isArt(target)) target.style.visibility = type === 'error' ? 'hidden' : ''
    }
    document.addEventListener('error', settled, true)
    document.addEventListener('load', settled, true)
    return () => {
      document.removeEventListener('error', settled, true)
      document.removeEventListener('load', settled, true)
    }
  }, [])
  return null
}
