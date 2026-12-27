'use client'
import { useMemo } from 'react'
import { serverClock } from '@/features/launch/time'

export type ServerClock = {
  now: () => Date
  /** For `useSyncExternalStore`: calls right after each full second, so that no second is skipped or shown twice */
  subscribe: (onSecond: () => void) => () => void
}

// The router keeps a page for the way back: minutes later it is mounted again with the same `serverNow`, and only the first
// look at that time tells how far the clock of this phone is off.
let latest: { serverNow: string; now: () => Date } | null = null
function clockOf(serverNow: string): () => Date {
  if (latest?.serverNow !== serverNow) latest = { serverNow, now: serverClock(serverNow) }
  return latest.now
}

/** The server's time on a phone whose own clock may be hours off (docs/04 §5.10 item 5). */
export function useServerClock(serverNow: string): ServerClock {
  return useMemo(() => {
    const now = clockOf(serverNow)
    return {
      now,
      subscribe(onSecond) {
        let timer: ReturnType<typeof setTimeout>
        const wait = () => {
          timer = setTimeout(
            () => {
              onSecond()
              wait()
            },
            1000 - (now().getTime() % 1000),
          )
        }
        wait()
        return () => clearTimeout(timer)
      },
    }
  }, [serverNow])
}
