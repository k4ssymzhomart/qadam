'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { HIT_AREA } from './hit-area'
import { VisuallyHidden } from './visually-hidden'

export type VerifiedBy = {
  school: string
  /** Display name of the teacher. Guests never get one: the public functions do not return it. */
  reviewer?: string | null
  /** «12 дек. 2026», formatted on the server */
  date: string
}

type Own = {
  size?: 16 | 20
  /** Prints «Проверено школой» next to the disc; without it only assistive technology reads the words */
  label?: boolean
  /** Who confirmed it: the badge becomes a button with a small popover. Leave it out inside a card that is one link. */
  by?: VerifiedBy
  className?: string
}
type VerifiedBadgeProps = Own & Omit<ComponentPropsWithoutRef<'span'>, keyof Own | 'children'>

const DISC = { 16: 'size-4', 20: 'size-5' } as const
const CHECK = { 16: 10, 20: 12 } as const
const EDGE = 16 // the popover keeps this distance from the edge of the screen

function Disc({ size }: { size: 16 | 20 }) {
  return (
    <span
      aria-hidden="true"
      className={cn('grid shrink-0 place-items-center rounded-full bg-violet text-white', DISC[size])}
    >
      <Glyph name="check" width={CHECK[size]} height={CHECK[size]} strokeWidth={3} />
    </span>
  )
}

/**
 * The violet tick of a confirmed work, participation or certificate (docs/02 §5.6.14). Render it only when data backs
 * it. With `by`, a tap or the mouse opens who confirmed it, for which school and when.
 */
export function VerifiedBadge({ size = 20, label = false, by, className, ...rest }: VerifiedBadgeProps) {
  const t = useTranslations('ui')
  if (by) return <BadgeButton size={size} label={label} by={by} className={className} {...rest} />
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5', className)} {...rest}>
      <Disc size={size} />
      {label ? (
        <span className="min-w-0 text-small-strong text-violet-press">{t('verified')}</span>
      ) : (
        <VisuallyHidden>{t('verified')}</VisuallyHidden>
      )}
    </span>
  )
}

function BadgeButton({ size, label, by, className, ...rest }: VerifiedBadgeProps & { size: 16 | 20; by: VerifiedBy }) {
  const t = useTranslations('ui')
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLSpanElement>(null)
  const dialog = useRef<HTMLSpanElement>(null)
  /** A press keeps it open; the mouse only while it is over the badge or the popover */
  const [pressed, setPressed] = useState(false)
  const [hovered, setHovered] = useState(false)
  const open = pressed || hovered

  const close = () => {
    setPressed(false)
    setHovered(false)
  }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) close()
    }
    // On the document: a popover that the mouse opened has no focus, and Esc has to close it all the same
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault() // not also the sheet the badge may stand in
      if (root.current?.contains(document.activeElement)) button.current?.focus()
      close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // Not modal, but whoever pressed the button hears the text at once
  useEffect(() => {
    if (pressed) dialog.current?.focus()
  }, [pressed])

  // The badge may stand anywhere in its row: a popover that would leave the screen moves to the left
  useLayoutEffect(() => {
    const box = popover.current
    if (!open || !box) return
    const { left, right } = box.getBoundingClientRect()
    const over = right - (document.documentElement.clientWidth - EDGE)
    if (over > 0) box.style.left = `${-Math.min(over, Math.max(left - EDGE, 0))}px`
  }, [open])

  return (
    <span
      ref={root}
      className={cn('relative inline-flex w-fit max-w-full', className)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onBlur={(e) => {
        // Without a next element it is Safari, which does not focus a pressed button, or another window
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setPressed(false)
      }}
      {...rest}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={t('verifiedBySchool', { school: by.school })}
        onClick={() => {
          if (!pressed) return setPressed(true)
          close()
          button.current?.focus()
        }}
        data-testid="verified-badge-button"
        // `static`: the target grows from the span around it, so it is not an overflow of the button
        className={cn(HIT_AREA, 'static inline-flex max-w-full items-center gap-1.5 rounded-full text-left')}
      >
        <Disc size={size} />
        {label && <span className="min-w-0 text-small-strong text-violet-press">{t('verified')}</span>}
      </button>
      {open && (
        // Padding, not a margin: the mouse crosses it on the way to the text without leaving the badge
        <span ref={popover} className="absolute top-full left-0 z-(--z-popover) block pt-2">
          <span
            ref={dialog}
            id={id}
            role="dialog"
            aria-labelledby={`${id}-who ${id}-where`}
            tabIndex={-1}
            data-testid="verified-badge-popover"
            className="flex w-max max-w-[min(18rem,calc(100vw-2rem))] items-start gap-2.5 rounded-option bg-white p-3.5 text-left shadow-popover motion-safe:animate-fade-in"
          >
            <Glyph name="check-circle" size={20} className="shrink-0 text-success" />
            <span className="flex min-w-0 flex-col gap-0.5 wrap-break-word">
              <span id={`${id}-who`} className="text-label text-ink">
                {by.reviewer ? t('verifiedReviewer', { name: by.reviewer }) : t('verified')}
              </span>
              <span id={`${id}-where`} className="text-small text-muted">
                {by.school} · {by.date}
              </span>
            </span>
          </span>
        </span>
      )}
    </span>
  )
}
