'use client'

import { useEffect, useRef, useState, type MouseEvent, type SyntheticEvent } from 'react'
import { MomentLayout } from '@/components/shell/moment-layout'
import { assertArtOnViolet, type ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { focusPressed, withoutRing } from '@/lib/restore-focus'
import { Art } from './art'
import { Button, type ButtonProps } from './button'

/** Device data like the rest under `qadam:`: signing out clears it. */
export type CelebrationKey = `qadam:${string}`

// Storage can throw (Safari private mode, blocked site data): «once» then holds until the page reloads.
const seenInMemory = new Set<string>()

export function hasCelebrated(key: CelebrationKey): boolean {
  if (seenInMemory.has(key)) return true
  try {
    return window.localStorage.getItem(key) !== null
  } catch {
    return false
  }
}

export function markCelebrated(key: CelebrationKey) {
  try {
    window.localStorage.setItem(key, '1')
  } catch {
    seenInMemory.add(key)
  }
}

type CelebrationScreenProps = {
  /** 280 px, so moderate art is fine on violet; unsafe art never is (docs/02 §4.3) */
  art: ArtName
  title: string
  body?: string
  /** Look and size come from here: white `lg`. Every press also closes the screen. */
  primary: ButtonProps
  /** The ghost under it; Esc presses it */
  secondary?: ButtonProps
  onClose?: () => void
  /** Shows itself once per device. Without it the caller decides, and the screen is open while it is rendered. */
  storageKey?: CelebrationKey
  'data-testid'?: string
}

/**
 * A one-time moment over the whole screen (docs/02 §5.4.14): `MomentLayout` in a native modal dialog, so the page behind
 * is inert and the focus goes back where it was.
 */
export function CelebrationScreen({
  art,
  title,
  body,
  primary,
  secondary,
  onClose,
  storageKey,
  'data-testid': testId = 'celebration-screen',
}: CelebrationScreenProps) {
  const [open, setOpen] = useState(storageKey === undefined)
  const ref = useRef<HTMLDialogElement>(null)
  const closed = useRef(false)

  // Storage is read after hydration: the server cannot know what this device has seen
  useEffect(() => {
    if (!storageKey || hasCelebrated(storageKey)) return
    const frame = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(frame)
  }, [storageKey])

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog || dialog.open) return
    focusPressed()
    withoutRing(() => {
      dialog.showModal()
      const heading = dialog.querySelector<HTMLElement>('h1')
      if (!heading) return
      heading.tabIndex = -1
      heading.focus()
    })
    if (storageKey) markCelebrated(storageKey)
  }, [open, storageKey])

  if (!open) return null
  assertArtOnViolet(art, 280)

  const close = () => {
    if (closed.current) return // the dialog's own `close` event leads back here
    closed.current = true
    withoutRing(() => ref.current?.close()) // hands the focus back before the dialog leaves the page
    setOpen(false)
    onClose?.()
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault()
    const ghost = ref.current?.querySelector<HTMLElement>('[data-celebration="secondary"]')
    if (ghost) ghost.click()
    else close()
  }

  return (
    <dialog
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onCancel={handleCancel}
      onClose={() => {
        // closed by the browser itself: a second Esc cannot be cancelled
        if (!ref.current?.open) close()
      }}
      data-testid={testId}
      className={cn(
        'm-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-violet p-0 outline-none',
        'z-(--z-fullscreen) backdrop:bg-violet motion-safe:animate-fade-in',
        '[&_h1]:outline-hidden', // a title that takes the focus is no control
      )}
    >
      <MomentLayout
        picture={<Art name={art} size={280} priority className="h-auto max-w-full motion-safe:animate-pop" />}
        title={title}
        body={body}
        primary={<Choice look={PRIMARY} button={primary} onPress={close} />}
        secondary={secondary && <Choice look={SECONDARY} button={secondary} onPress={close} />}
      />
    </dialog>
  )
}

const PRIMARY = { variant: 'white', size: 'lg', block: true, 'data-celebration': 'primary' } as const
const SECONDARY = {
  variant: 'ghost',
  tone: 'onViolet',
  block: true,
  'data-celebration': 'secondary',
} as const

type ChoiceProps = { look: typeof PRIMARY | typeof SECONDARY; button: ButtonProps; onPress: () => void }

/** The caller's button in the look of a moment; the screen closes after its own handler. */
function Choice({ look, button, onPress }: ChoiceProps) {
  const onClick = (event: MouseEvent<HTMLAnchorElement> & MouseEvent<HTMLButtonElement>) => {
    button.onClick?.(event)
    onPress()
  }
  return <Button {...({ ...button, ...look, onClick } as ButtonProps)} />
}
