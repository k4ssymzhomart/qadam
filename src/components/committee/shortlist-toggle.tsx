'use client'
import { useTranslations } from 'next-intl'
import { useOptimistic, useState } from 'react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import type { ActionResult } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { keepStar, useKeptStar } from './stars'

/** `toggleShortlist` itself: a Server Action can be passed on from a page as well as from a client list. */
export type ShortlistAction = (input: { studentId: string; on: boolean }) => Promise<ActionResult<{ on: boolean }>>

export type ShortlistToggleProps = {
  studentId: string
  /** The display name, for people who hear a list full of stars */
  name: string
  saved: boolean
  action: ShortlistAction
  /** icon: the star of a card · button: «В шортлист» on the page of the student */
  variant?: 'icon' | 'button'
  /** The server has agreed: for a list that counts, or shows the same student twice */
  onSaved?: (on: boolean) => void
  /** Layout only */
  className?: string
  'data-testid'?: string
}

/** The star answers at once and goes back when the server refuses (P5-S11). A second tap waits for the first. */
export function ShortlistToggle({
  studentId,
  name,
  saved,
  action,
  variant = 'icon',
  onSaved,
  ...rest
}: ShortlistToggleProps) {
  const t = useTranslations('committee')
  const [pending, act] = useAct()
  // Another star of this student may have been tapped since: beside the list, on the page of the student, before Back
  const kept = useKeptStar(studentId)
  const [state, setState] = useState({ saved, kept, on: kept?.on ?? saved })
  if (state.saved !== saved)
    setState({ saved, kept, on: saved }) // the list knows better, e.g. after a refresh
  else if (state.kept !== kept) setState({ saved, kept, on: kept?.on ?? saved })
  const [on, show] = useOptimistic(state.on)

  const press = () => {
    if (pending) return
    const next = !on
    void act(
      () => {
        show(next)
        return action({ studentId, on: next })
      },
      {
        // The star says it by itself; the words of the button change without a sound
        done: variant === 'button' ? t(next ? 'added' : 'removed') : undefined,
        onOk: () => {
          keepStar(studentId, next)
          onSaved?.(next)
        },
      },
    )
  }
  const button = { onClick: press, 'aria-busy': pending || undefined, ...rest }
  const glyph = on ? 'star-filled' : 'star'

  return variant === 'icon' ? (
    <IconButton glyph={glyph} label={t('starNamed', { name })} pressed={on} {...button} />
  ) : (
    // Half of the bar on a phone: «В шортлист» fits its line, and the two lines after the tap are no higher than one was
    <Button variant="soft" block icon={glyph} {...button} className={cn('px-3 py-1', button.className)}>
      {t(on ? 'shortlistRemove' : 'shortlistAdd')}
    </Button>
  )
}
