'use client'
import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Own = {
  /** single: a radiogroup of `Chip as="radio"` · multi: a group of `aria-pressed` toggles · none: links or filters. */
  selection: 'single' | 'multi' | 'none'
  /** scroll: one row with scroll-snap and 24 px edge fades; place it full-bleed (its padding lines chips up with the page). */
  layout?: 'wrap' | 'scroll'
  /** scroll: false when the first chip has to stay in sight, however far away the chosen ones are */
  follows?: boolean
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
    // A chip may be wider than the screen here: its words stay on one line
    'scrollbar-hidden flex snap-x gap-2 overflow-x-auto py-1 *:max-w-none *:shrink-0 *:snap-start *:whitespace-nowrap',
    'scroll-px-page px-page mask-x-from-[calc(100%-var(--spacing-page))]',
    'max-[359px]:scroll-px-page-sm max-[359px]:px-page-sm max-[359px]:mask-x-from-[calc(100%-var(--spacing-page-sm))]',
  ),
} as const

/**
 * Scrolls only the row, never the page: the chosen chip may lie past the edge on a phone or in Kazakh. It goes to the
 * chip's own snap point; the shortest way would end between two of them, and the row would snap back.
 */
function reveal(row: HTMLElement, chip: Element) {
  const box = row.getBoundingClientRect()
  const { left, right } = chip.getBoundingClientRect()
  const edge = parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0
  if (left < box.left + edge || right > box.right - edge) row.scrollLeft += left - box.left - edge
}

/** A row of chips (docs/02 §5.5.14), gap 8, with a visually hidden legend. */
export function ChipGroup({
  selection,
  layout = 'wrap',
  follows = true,
  legend,
  children,
  className,
  ...rest
}: ChipGroupProps) {
  const ref = useRef<HTMLDivElement>(null)
  const shown = useRef<Element | null>(null)
  useEffect(() => {
    if (layout !== 'scroll' || !follows || !ref.current) return
    const chosen = ref.current.querySelector('[aria-current], [aria-pressed="true"], input:checked')
    if (chosen && chosen !== shown.current) reveal(ref.current, chosen)
    shown.current = chosen
  })
  const row = (
    <div ref={ref} className={LAYOUT[layout]}>
      {children}
    </div>
  )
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
