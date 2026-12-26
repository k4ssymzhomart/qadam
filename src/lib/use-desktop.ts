'use client'
import { useSyncExternalStore } from 'react'

const media = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 75rem)') : null)
const subscribe = (changed: () => void) => {
  const query = media()
  query?.addEventListener('change', changed)
  return () => query?.removeEventListener('change', changed)
}

/**
 * Whether the window is as wide as `lg:`, for parts of which only one may exist: a second copy hidden with CSS would load
 * its files too. `onServer`: the answer for the HTML; hide the part with CSS as well, until the page has started.
 */
export const useDesktop = (onServer = false): boolean =>
  useSyncExternalStore(
    subscribe,
    () => media()?.matches ?? onServer,
    () => onServer,
  )
