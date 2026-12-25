'use client'
import { useCallback, useEffect, useEffectEvent, useRef } from 'react'

type PollingOptions = {
  /** No calls while the tab is hidden, and one right away when it comes back. Default true */
  pauseWhenHidden?: boolean
}

/**
 * Calls `fn` now and then `intervalMs` after each call has settled, so a slow answer never piles up (docs/03 §12.4).
 * `null` stops it. A failed call is not reported: the next one tries again. Returns `refresh()`, one call out of turn
 * (e.g. on `focus`), which restarts the interval.
 */
export function usePolling(
  fn: () => unknown,
  intervalMs: number | null,
  { pauseWhenHidden = true }: PollingOptions = {},
): () => void {
  const call = useEffectEvent(fn)
  const poke = useRef<() => void>(() => {})

  useEffect(() => {
    if (intervalMs === null) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let busy = false
    let stopped = false
    const hidden = () => pauseWhenHidden && document.visibilityState === 'hidden'

    async function tick() {
      clearTimeout(timer)
      if (busy || stopped || hidden()) return
      busy = true
      try {
        await call()
      } catch {
        // the next call tries again
      }
      busy = false
      if (!stopped && !hidden()) timer = setTimeout(tick, intervalMs!)
    }
    const onVisibility = () => (hidden() ? clearTimeout(timer) : void tick())

    poke.current = () => void tick()
    if (pauseWhenHidden) document.addEventListener('visibilitychange', onVisibility)
    void tick()
    return () => {
      stopped = true
      poke.current = () => {}
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [intervalMs, pauseWhenHidden])

  return useCallback(() => poke.current(), [])
}
