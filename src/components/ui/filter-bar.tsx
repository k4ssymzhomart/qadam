'use client'

import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { Chip } from './chip'
import { ChipGroup } from './chip-group'

export type FilterToggle = {
  key: string
  label: string
  selected: boolean
  onToggle: () => void
  testId?: string
}
/** A filter that is set and has no quick toggle: its chip takes it off again. */
export type ActiveFilter = { key: string; label: string; onRemove: () => void }

type Own = {
  /** Names the row of chips; visually hidden */
  legend: string
  /** Opens the `FilterSheet` */
  onOpenFilters: () => void
  /** How many filters are set, in the trigger's white circle */
  activeCount: number
  /** 3–5 quick filters (docs/02 §5.7.13) */
  toggles: FilterToggle[]
  active?: ActiveFilter[]
  triggerTestId?: string
  /** What it sticks under: the bar of a root page is gone from 768 px, the bar of a pushed page stays */
  under?: 'root' | 'pushed'
  className?: string
}
export type FilterBarProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children'>

/**
 * Fammy filter row (docs/02 §5.7.13), sticky under the header and with a line under it while it sticks. The state
 * belongs to the caller. Place it full-bleed: the row pads itself, so the chips can run to the edge of the screen.
 */
export function FilterBar({
  legend,
  onOpenFilters,
  activeCount,
  toggles,
  active = [],
  triggerTestId,
  under = 'root',
  className,
  ...rest
}: FilterBarProps) {
  const triggerId = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const measure = () => {
      const bar = ref.current
      if (!bar) return
      const line = parseFloat(getComputedStyle(bar).top) || 0
      setStuck(window.scrollY > 0 && bar.getBoundingClientRect().top <= line)
    }
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [])

  return (
    <div
      ref={ref}
      data-stuck={stuck || undefined}
      className={cn(
        'sticky top-(--header-h) z-(--z-sticky) border-b bg-white py-1.5',
        stuck ? 'border-line' : 'border-transparent',
        under === 'root' && 'md:top-0',
        className,
      )}
      {...rest}
    >
      {/* «Фильтры · 2» says that some are set, also when their chips lie past the edge */}
      <ChipGroup selection="none" layout="scroll" follows={false} legend={legend}>
        <Chip
          as="filterTrigger"
          id={triggerId}
          count={activeCount}
          onClick={onOpenFilters}
          data-testid={triggerTestId}
        />
        {active.map((filter) => (
          <Chip
            key={filter.key}
            removable
            selected
            label={filter.label}
            onClick={() => {
              document.getElementById(triggerId)?.focus({ preventScroll: true }) // this chip is about to go
              filter.onRemove()
            }}
          />
        ))}
        {toggles.map((toggle) => (
          <Chip
            key={toggle.key}
            label={toggle.label}
            selected={toggle.selected}
            onClick={toggle.onToggle}
            data-testid={toggle.testId}
          />
        ))}
      </ChipGroup>
    </div>
  )
}
