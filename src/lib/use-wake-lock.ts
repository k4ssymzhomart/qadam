'use client'
import { useEffect } from 'react'

/** Safari on the iPhone gives the lock only after a touch of this page, so a refusal is not the last word. */
const TOUCHES = ['touchend', 'click', 'keydown'] as const

/**
 * Keeps the screen on while `active` and the page is in sight (docs/04 §5.10). The browser takes the lock away from a
 * hidden page, so it is asked for again on the way back. Without the API, or with a battery that is nearly empty, the
 * phone dims as usual.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let asking = false
    let stopped = false

    const release = (held: WakeLockSentinel | null) => void held?.release().catch(() => {})
    async function ask() {
      if (stopped || asking || document.visibilityState === 'hidden' || (lock && !lock.released)) return
      asking = true
      try {
        const held = await navigator.wakeLock.request('screen')
        if (stopped) release(held)
        else lock = held
      } catch {
        // the next touch or the next return to the page asks again
      }
      asking = false
    }
    const onEvent = () => void ask()

    void ask()
    document.addEventListener('visibilitychange', onEvent)
    for (const touch of TOUCHES) document.addEventListener(touch, onEvent, { passive: true })
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onEvent)
      for (const touch of TOUCHES) document.removeEventListener(touch, onEvent)
      release(lock)
    }
  }, [active])
}
