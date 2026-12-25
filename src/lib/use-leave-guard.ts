'use client'
import { useCallback, useEffect, useRef } from 'react'

type LeaveGuard = {
  dirty: boolean
  /** The question is on the screen; the guard comes back when the answer was to stay */
  asking: boolean
  /** The back button was pressed: ask */
  onBack: () => void
}

/**
 * For a form with something typed in it. Closing or reloading the tab asks through the browser. The back button of a
 * phone calls `onBack` instead of leaving: one more history entry of this page takes the press.
 * Returns `release`: await it before navigating away, so that entry does not stay behind.
 */
export function useLeaveGuard({ dirty, asking, onBack }: LeaveGuard): () => Promise<void> {
  const armed = useRef(false)
  const released = useRef<(() => void) | null>(null)
  const latest = useRef({ dirty, onBack })
  useEffect(() => {
    latest.current = { dirty, onBack }
  })

  useEffect(() => {
    if (!dirty) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [dirty])

  useEffect(() => {
    if (!dirty || asking || armed.current) return
    armed.current = true
    window.history.pushState(null, '', window.location.href)
  }, [dirty, asking])

  useEffect(() => {
    const back = (event: PopStateEvent) => {
      if (!armed.current) return
      if (!released.current && !event.state) return // a link inside the page, like the skip link
      armed.current = false
      if (released.current) released.current()
      else if (latest.current.dirty) latest.current.onBack()
      else window.history.back() // saved meanwhile: the press goes where it was meant to
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])

  return useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!armed.current) return resolve()
        released.current = () => {
          released.current = null
          resolve()
        }
        window.history.back()
      }),
    [],
  )
}
