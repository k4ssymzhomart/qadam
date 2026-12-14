'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState, type ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { VisuallyHidden } from './visually-hidden'

export type SkeletonVariant = 'card' | 'row' | 'line'

type SkeletonProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  /** `card` radius 24 · `row` 56 tall · `line` 14 tall at 60 % and 40 % width */
  variant?: SkeletonVariant
  /** Blocks to draw; defaults: 1 card, 3 rows, 2 lines. */
  count?: number
  /** `mist` blocks on white (default) · `white` blocks on mist */
  tone?: 'mist' | 'white'
  /** Card height in px: match the final card. */
  cardHeight?: number
}

const DELAY_MS = 300 // appears only after 300 ms, so it never flashes
const SHAPE = { card: 'w-full rounded-card', row: 'h-14 w-full rounded-field', line: 'h-3.5 rounded-full' } as const
const GAP = { card: 'gap-3', row: 'gap-2', line: 'gap-2' } as const
const COUNT = { card: 1, row: 3, line: 2 } as const
const TONE = { mist: 'bg-mist', white: 'bg-white' } as const
const LINE_WIDTH = ['w-3/5', 'w-2/5'] as const

/** Skeleton (docs/02 §5.4.10): placeholder blocks in the final geometry; `aria-busy` with a hidden `ui.loading`. */
export function Skeleton({
  variant = 'line',
  count,
  tone = 'mist',
  cardHeight = 160,
  className,
  ...rest
}: SkeletonProps) {
  const t = useTranslations('ui')
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [])

  if (!visible) return null
  return (
    <div
      aria-busy="true"
      data-testid="skeleton"
      data-variant={variant}
      className={cn('flex flex-col', GAP[variant], className)}
      {...rest}
    >
      <VisuallyHidden>{t('loading')}</VisuallyHidden>
      {Array.from({ length: count ?? COUNT[variant] }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          style={variant === 'card' ? { height: cardHeight } : undefined}
          className={cn(
            'motion-safe:animate-pulse-soft',
            TONE[tone],
            SHAPE[variant],
            variant === 'line' && LINE_WIDTH[index % 2],
          )}
        />
      ))}
    </div>
  )
}
