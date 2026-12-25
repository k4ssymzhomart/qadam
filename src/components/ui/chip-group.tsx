import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Own = {
  /** single: a radiogroup of `Chip as="radio"` · multi: a group of `aria-pressed` toggles · none: links or filters. */
  selection: 'single' | 'multi' | 'none'
  /** scroll: one row with scroll-snap and 24 px edge fades; place it full-bleed (its padding lines chips up with the page). */
  layout?: 'wrap' | 'scroll'
  /** Names the group; visually hidden. */
  legend: string
  children: ReactNode
  /** Layout only. */
  className?: string
}
/** The root is a `<fieldset>` (single, multi) or a `<div role="group">` (none). */
export type ChipGroupProps = Own & Omit<HTMLAttributes<HTMLElement>, keyof Own | 'role'>

const LAYOUT = {
  wrap: 'flex flex-wrap gap-2',
  scroll: cn(
    'scrollbar-hidden flex snap-x gap-2 overflow-x-auto py-1 *:shrink-0 *:snap-start *:whitespace-nowrap',
    'scroll-px-page px-page mask-x-from-[calc(100%-var(--spacing-page))]',
    'max-[359px]:scroll-px-page-sm max-[359px]:px-page-sm max-[359px]:mask-x-from-[calc(100%-var(--spacing-page-sm))]',
  ),
} as const

/** A row of chips (docs/02 §5.5.14), gap 8, with a visually hidden legend. */
export function ChipGroup({ selection, layout = 'wrap', legend, children, className, ...rest }: ChipGroupProps) {
  const row = <div className={LAYOUT[layout]}>{children}</div>
  if (selection === 'none') {
    return (
      <div role="group" aria-label={legend} className={cn('min-w-0', className)} {...rest}>
        {row}
      </div>
    )
  }
  return (
    <fieldset role={selection === 'single' ? 'radiogroup' : undefined} className={cn('min-w-0', className)} {...rest}>
      <legend className="sr-only">{legend}</legend>
      {row}
    </fieldset>
  )
}
