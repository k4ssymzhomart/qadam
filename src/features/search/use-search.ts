'use client'
import { unstable_rethrow } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState, useTransition } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { searchAll } from './actions'
import { isSearchable } from './state'
import type { SearchGroup } from './types'

/** Every section at once, so the chips answer without asking again */
export type SearchAnswer = { q: string; groups: SearchGroup[] }

/**
 * For whoever comes back from a result: the list is there at once, and the page finds its place again. Only for them: when
 * a session has ended, somebody else may sign in without a new page.
 */
let last: { viewerId: string; answer: SearchAnswer } | null = null
const kept = (viewerId: string, q: string) => (last?.viewerId === viewerId && last.answer.q === q ? last.answer : null)

/** A phone may wait for minutes for an answer that was lost on the way. After this time the page says so. */
const PATIENCE = 10_000

/**
 * Asks for `q` when there is enough of it. One question is on its way at a time and only the newest waits, because Next
 * sends Server Actions one after another: on a slow network every word on the way would otherwise hold up the last one. One
 * that nobody answers ends its turn after `PATIENCE`; should the answer come after all, it still counts.
 */
export function useSearch(viewerId: string, q: string, onAnswer: (answer: SearchAnswer) => void) {
  const online = useOnline()
  const [answer, setAnswer] = useState(() => kept(viewerId, q))
  const [failed, setFailed] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const turn = useRef(Promise.resolve())
  const answered = useEffectEvent(onAnswer)
  const [, start] = useTransition()

  const wanted = isSearchable(q) ? q : null
  const open = wanted !== null && answer?.q !== wanted
  useEffect(() => {
    if (!wanted || !open || !online) return
    let over = false
    const before = turn.current
    const ask = async () => {
      await before
      if (over) return // somebody has typed on: this one is never sent
      setFailed(null) // the same word may have failed before
      const question = searchAll({ q: wanted, section: 'all' })
        .catch((error: unknown) => {
          try {
            unstable_rethrow(error)
          } catch (navigation) {
            // Signed out meanwhile: thrown where React hears it, the router opens the sign-in page
            start(() => {
              throw navigation
            })
          }
          return null
        })
        .then((result) => {
          if (over) return // an older answer never replaces a newer one
          if (!result?.ok) return setFailed(wanted)
          const next = { q: wanted, groups: result.data }
          last = { viewerId, answer: next }
          setAnswer(next)
          answered(next)
        })
      let alarm: ReturnType<typeof setTimeout> | undefined
      const silence = new Promise<void>((resolve) => {
        alarm = setTimeout(() => {
          if (!over) setFailed(wanted)
          resolve()
        }, PATIENCE)
      })
      await Promise.race([question, silence])
      clearTimeout(alarm)
    }
    turn.current = ask()
    return () => {
      over = true
    }
  }, [viewerId, wanted, open, online, attempt])

  const lost = open && (!online || failed === wanted)
  return {
    /** The last answer; its `q` says to what */
    answer,
    asking: open && !lost,
    failed: lost,
    retry: () => {
      // Behind a question that hangs Next would not send this one. A step in the address, even to itself, goes past it.
      window.history.replaceState(null, '', window.location.href)
      setFailed(null)
      setAttempt(attempt + 1)
    },
  }
}
