'use client'

import { useLocale } from 'next-intl'
import { useEffect, useState, type ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'

type Own = {
  /** A whole number; `null` while there is nothing to count («—») */
  value: number | null
  /** Under the number */
  label?: string
  /** After the number, in smaller type: «из 300», «мс» */
  suffix?: string
  size?: 'title' | 'title-xl' | 'display-xl'
  /** White text on a violet card */
  onViolet?: boolean
  /** `polite` on admin pages; the presenter screen says nothing */
  'aria-live'?: 'polite' | 'off'
  className?: string
}
export type LiveCounterProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children'>

const NUMBER = { title: 'text-title', 'title-xl': 'text-title-xl', 'display-xl': 'text-display-xl' } as const
const SUFFIX = { title: 'text-label', 'title-xl': 'text-heading', 'display-xl': 'text-title' } as const
const LABEL = { title: 'text-label', 'title-xl': 'text-lead', 'display-xl': 'text-lead' } as const

/** A little longer than `--dur-slow`, the 400 ms of the roll */
const ROLLED_MS = 480

/** «1 240», in English «1,240»: what Intl writes, but the same on the server and in a browser without Kazakh. */
const written = (value: number | null, locale: string) =>
  value === null ? '—' : String(value).replace(/\B(?=(\d{3})+$)/g, locale === 'en' ? ',' : '\u00a0')

// The two digits of one place stand one above the other, and the pair moves by one line. They are drawn from attributes,
// so the text of the page is the new number from the first moment: for a screen reader, a copy, a test.
const PAIR = cn(
  'flex h-[200%] flex-col transition-[translate] duration-(--dur-slow) ease-standard',
  'before:h-1/2 before:content-[attr(data-upper)] after:h-1/2 after:content-[attr(data-lower)]',
)

function Roll({ from, to, up }: { from: string; to: string; up: boolean }) {
  return (
    <span aria-hidden="true" className="absolute inset-0 flex justify-end overflow-clip motion-reduce:hidden">
      {Array.from(to, (now, index) => {
        const before = from.at(index - to.length) ?? '' // places are counted from the right: 99 → 100
        const key = to.length - index
        return before === now ? (
          <span key={key} data-digit={now} className="before:content-[attr(data-digit)]" />
        ) : (
          <span
            key={key}
            data-upper={up ? before : now}
            data-lower={up ? now : before}
            className={cn(PAIR, up ? '-translate-y-1/2 starting:translate-y-0' : 'starting:-translate-y-1/2')}
          />
        )
      })}
    </span>
  )
}

/**
 * A number that is polled (docs/02 §5.6.18): the digits that change roll in 400 ms, up or down; under reduced motion the
 * number simply changes. Nothing around it moves until it has a digit more.
 */
export function LiveCounter({
  value,
  label,
  suffix,
  size = 'title',
  onViolet = false,
  className,
  'aria-live': live,
  ...rest
}: LiveCounterProps) {
  const locale = useLocale()
  const [shown, setShown] = useState(value)
  const [roll, setRoll] = useState<{ from: number; to: number } | null>(null)
  if (value !== shown) {
    setShown(value)
    setRoll(value === null || shown === null ? null : { from: shown, to: value })
  }
  useEffect(() => {
    if (!roll) return
    const timer = setTimeout(() => setRoll(null), ROLLED_MS)
    return () => clearTimeout(timer)
  }, [roll])

  return (
    <div
      aria-live={live}
      aria-atomic={live === 'polite' || undefined}
      className={cn(onViolet ? 'text-white' : 'text-ink', className)}
      {...rest}
    >
      <p className={cn('flex flex-wrap items-baseline gap-x-2 tabular-nums', NUMBER[size])}>
        <span className="relative inline-block">
          <span className={cn(roll && 'motion-safe:opacity-0')}>{written(value, locale)}</span>
          {roll && (
            <Roll
              key={`${roll.from}-${roll.to}`}
              from={written(roll.from, locale)}
              to={written(roll.to, locale)}
              up={roll.to > roll.from}
            />
          )}
        </span>
        {suffix && <span className={SUFFIX[size]}>{suffix}</span>}
      </p>
      {label && <p className={cn('wrap-break-word', LABEL[size], onViolet ? 'text-white' : 'text-muted')}>{label}</p>}
    </div>
  )
}
