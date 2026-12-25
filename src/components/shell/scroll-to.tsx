'use client'
import { useEffect } from 'react'

/** `?section=privacy` opens the page at that section; the header is sticky, hence the scroll margin on the target. */
export function ScrollTo({ id }: { id: string }) {
  useEffect(() => {
    // In braces: newer browsers return a promise here, and React would take it for the cleanup of the effect
    document.getElementById(id)?.scrollIntoView()
  }, [id])
  return null
}
