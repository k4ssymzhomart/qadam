'use client'
import { useTranslations } from 'next-intl'
import { useCallback, useId, useSyncExternalStore } from 'react'
import { CelebrationScreen, hasCelebrated, markCelebrated } from '@/components/ui/celebration-screen'
import { restoreFocus, whatWasPressed, type Pressed } from '@/lib/restore-focus'

export const FIRST_JOIN_KEY = 'qadam:celebrated:first_join'

// The answer to a join also refreshes the page, and the button that asked may leave with its state. So the moment lives
// here: the first `FirstJoinCelebration` on the page shows it, and the next one takes over when that one goes.
let waiting: { after: () => void; pressed: Pressed | null } | null = null
const hosts: string[] = []
const listeners = new Set<() => void>()
const emit = () => [...listeners].forEach((listener) => listener())

function finish() {
  const done = waiting
  waiting = null
  emit()
  if (!done) return
  done.after()
  // On /home the joined action has left «Для тебя» with its button. The closed screen keeps the focus for one frame.
  requestAnimationFrame(() => restoreFocus(done.pressed))
}

/**
 * Opens the moment for the first registration on this device; `after` runs once it is closed. False when there is
 * nothing to celebrate: the caller then goes on by itself.
 */
export function celebrateFirstJoin(after: () => void): boolean {
  if (hosts.length === 0 || waiting || hasCelebrated(FIRST_JOIN_KEY)) return false
  markCelebrated(FIRST_JOIN_KEY)
  waiting = { after, pressed: whatWasPressed() }
  emit()
  return true
}

/**
 * «Первая акция — ты в деле!» (docs/02 §4.6). Every `JoinButton` brings one; a page whose join block changes with the
 * state puts one more outside that block.
 */
export function FirstJoinCelebration() {
  const t = useTranslations('volunteer.celebrate')
  const id = useId()
  const subscribe = useCallback(
    (listener: () => void) => {
      hosts.push(id)
      listeners.add(listener)
      return () => {
        hosts.splice(hosts.indexOf(id), 1)
        listeners.delete(listener)
        if (!waiting) return
        if (hosts.length > 0) emit()
        else finish() // nobody left to show it: at least the toast
      }
    },
    [id],
  )
  const mine = useSyncExternalStore(
    subscribe,
    () => waiting !== null && hosts[0] === id,
    () => false,
  )
  if (!mine) return null
  return (
    <CelebrationScreen
      art="sneaker"
      title={t('firstJoinTitle')}
      body={t('firstJoinBody')}
      primary={{ children: t('firstJoinAction') }}
      onClose={finish}
    />
  )
}
