'use client'
import { useSyncExternalStore, type ReactNode } from 'react'

const atDesk = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 75rem) and (pointer: fine)') : null
const subscribe = (changed: () => void) => {
  const query = atDesk()
  query?.addEventListener('change', changed)
  return () => query?.removeEventListener('change', changed)
}

/**
 * A scanner is held in the hand: from 1200 px with a mouse, `instead` stands in its place (docs/02 §7.26) and no camera is
 * asked for. Only one of the two exists; until the page has started both are in the HTML, and CSS shows the right one.
 */
export function PhoneOnly({ instead, children }: { instead: ReactNode; children: ReactNode }) {
  const desk = useSyncExternalStore<boolean | null>(
    subscribe,
    () => atDesk()?.matches ?? false,
    () => null,
  )
  return (
    <>
      {desk !== true && <div className="contents lg:pointer-fine:hidden">{children}</div>}
      {desk !== false && <div className="hidden lg:pointer-fine:contents">{instead}</div>}
    </>
  )
}
