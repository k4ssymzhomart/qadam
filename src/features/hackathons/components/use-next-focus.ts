'use client'
import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * Most answers take the pressed button away, before or after a sheet has closed. Then the keyboard goes on from what
 * stands in `root` now. Call the result when something is pressed: only then the focus was here.
 */
export function useNextFocus(root: RefObject<HTMLElement | null>, state: unknown, inSheet: boolean): () => void {
  const acted = useRef(false)
  useLayoutEffect(() => {
    if (!acted.current || inSheet || document.activeElement !== document.body) return
    const next = root.current?.querySelector<HTMLElement>('a[href], button') ?? root.current
    next?.focus({ preventScroll: true })
    acted.current = false
  }, [root, state, inSheet])
  return () => {
    acted.current = true
  }
}
