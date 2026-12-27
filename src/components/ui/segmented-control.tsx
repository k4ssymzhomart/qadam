'use client'

import { useId, useRef, type ComponentPropsWithoutRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { HIT_AREA } from './hit-area'

/** `testId` lands on the radio input (radio) or the tab button (tabs). */
export type SegmentOption = { value: string; label: string; count?: number; testId?: string }

type Own = {
  /** 2 to 4 segments of equal width; labels wrap to two lines instead of truncating. */
  options: SegmentOption[]
  value: string
  onChange: (value: string) => void
  size?: 'md' | 'sm'
  /** `tabs` switches lists (tablist + tabs); `radio` picks a value (radiogroup of native radios). */
  semantics: 'tabs' | 'radio'
  /** radio: the native group name (generated when omitted). */
  name?: string
  /** tabs: id of the tabpanel the selected tab controls; each tab id is `${panelId}-tab-${value}`. */
  panelId?: string
  className?: string
}
export type SegmentedControlProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'role' | 'children'>

const TRACK = { md: 'min-h-11', sm: 'min-h-9' } as const
const SEGMENT = {
  // the target reaches over the track's padding: 44 px like the track
  md: "min-h-9 px-3 py-1 text-label before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']",
  sm: cn('min-h-7 px-2.5 py-0.5 text-small-strong', HIT_AREA),
} as const
// `rem` grows with the reader's text size: at 200 % the words no longer fit side by side, so the segments stack
// On a phone «Волонтёрство» is wider than a quarter: there four words share the width by their length, and nothing slides
const COLUMNS = {
  2: 'grid-cols-2 @max-[12rem]:grid-cols-1',
  3: 'grid-cols-3 @max-[15rem]:grid-cols-1',
  4: 'grid-cols-4 @max-[28rem]:grid-cols-[repeat(4,auto)] @max-[19rem]:grid-cols-1',
} as const
/** On a phone of 320 px three words would stand edge to edge */
const TIGHT = {
  2: '',
  3: '@max-[18.5rem]:px-1 @max-[18.5rem]:text-small-strong',
  4: 'min-w-11 @max-[28rem]:px-1 @max-[22rem]:text-small-strong @max-[19rem]:text-label',
} as const
const STACKED = {
  2: { pill: '@max-[12rem]:hidden', active: '@max-[12rem]:bg-ink' },
  3: { pill: '@max-[15rem]:hidden', active: '@max-[15rem]:bg-ink' },
  4: { pill: '@max-[28rem]:hidden', active: '@max-[28rem]:bg-ink' },
} as const
const PILL_WIDTH = { 2: 'w-1/2', 3: 'w-1/3', 4: 'w-1/4' } as const
const PILL_OFFSET = ['translate-x-0', 'translate-x-full', 'translate-x-2/1', 'translate-x-3/1'] as const

/** Index the arrow keys move to (wrapping); up and down only for radios (APG). */
function targetIndex(key: string, index: number, last: number, vertical: boolean): number | null {
  if (key === 'ArrowRight' || (vertical && key === 'ArrowDown')) return index === last ? 0 : index + 1
  if (key === 'ArrowLeft' || (vertical && key === 'ArrowUp')) return index === 0 ? last : index - 1
  if (key === 'Home') return 0
  if (key === 'End') return last
  return null
}

/** Fammy segmented control (docs/02 §5.3.7): mist track, the active segment is an ink pill that slides in 160 ms. */
export function SegmentedControl({
  options,
  value,
  onChange,
  size = 'md',
  semantics,
  name,
  panelId,
  className,
  ...rest
}: SegmentedControlProps) {
  const autoId = useId()
  const items = useRef<(HTMLElement | null)[]>([])
  const columns = Math.min(Math.max(options.length, 2), 4) as 2 | 3 | 4
  const selected = options.findIndex((o) => o.value === value)
  const groupName = name ?? `${autoId}-segment`
  const tabId = (v: string) => `${panelId ?? autoId}-tab-${v}`

  // Selection follows focus for both semantics; preventDefault also stops the browser's own radio arrow keys.
  function onKeyDown(e: KeyboardEvent<HTMLElement>, index: number) {
    const next = targetIndex(e.key, index, options.length - 1, semantics === 'radio')
    const option = next === null ? undefined : options[next]
    if (next === null || !option) return
    e.preventDefault()
    if (option.value !== value) onChange(option.value)
    items.current[next]?.focus()
  }

  const segment = (active: boolean) =>
    cn(
      'relative flex items-center justify-center rounded-full text-center break-words select-none',
      'transition-colors duration-(--dur-fast) ease-standard',
      SEGMENT[size],
      TIGHT[columns],
      active ? cn('text-white', STACKED[columns].active) : 'text-ink',
    )

  return (
    <div
      role={semantics === 'tabs' ? 'tablist' : 'radiogroup'}
      className={cn('@container w-full rounded-sheet bg-mist p-1', TRACK[size], className)}
      {...rest}
    >
      <div className={cn('relative grid', COLUMNS[columns])}>
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-y-0 left-0 rounded-full bg-ink',
            'motion-safe:transition-transform motion-safe:duration-(--dur-fast) motion-safe:ease-standard',
            PILL_WIDTH[columns],
            PILL_OFFSET[selected] ?? 'hidden',
            STACKED[columns].pill,
          )}
        />
        {options.map((option, index) => {
          const active = index === selected
          const content = (
            <span>
              {option.label}
              {option.count !== undefined && (
                <>
                  {' '}
                  <span aria-hidden="true">·</span> <span className="tabular-nums">{option.count}</span>
                </>
              )}
            </span>
          )
          if (semantics === 'tabs') {
            return (
              <button
                key={option.value}
                ref={(el) => {
                  items.current[index] = el
                }}
                type="button"
                role="tab"
                id={tabId(option.value)}
                data-testid={option.testId}
                aria-selected={active}
                aria-controls={active ? panelId : undefined}
                tabIndex={active || (selected < 0 && index === 0) ? 0 : -1}
                onClick={() => {
                  if (!active) onChange(option.value)
                }}
                onKeyDown={(e) => onKeyDown(e, index)}
                className={segment(active)}
              >
                {content}
              </button>
            )
          }
          return (
            <label
              key={option.value}
              className={cn(
                segment(active),
                'cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)',
              )}
            >
              <input
                ref={(el) => {
                  items.current[index] = el
                }}
                type="radio"
                name={groupName}
                value={option.value}
                data-testid={option.testId}
                checked={active}
                onChange={() => onChange(option.value)}
                onKeyDown={(e) => onKeyDown(e, index)}
                className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
              />
              {content}
            </label>
          )
        })}
      </div>
    </div>
  )
}
