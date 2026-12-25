'use client'

import { useState, type ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { HIT_AREA } from './hit-area'

type Own = {
  checked?: boolean
  defaultChecked?: boolean
  /** Changes apply immediately; the caller confirms them with the ui.saved toast. */
  onCheckedChange?: (checked: boolean) => void
  /** Accessible name when no visible row label names the switch; in a row pass `aria-labelledby` instead. */
  label?: string
  className?: string
}
export type ToggleProps = Own &
  Omit<ComponentPropsWithoutRef<'button'>, keyof Own | 'role' | 'type' | 'value' | 'defaultValue' | 'children'>

/** Fammy toggle 52 × 32 (docs/02 §5.5.8): violet when on; mist with a 1.5 px gray inset border when off (§0.2 #4). */
export function Toggle({
  checked,
  defaultChecked = false,
  onCheckedChange,
  label,
  className,
  onClick,
  ...rest
}: ToggleProps) {
  const [own, setOwn] = useState(defaultChecked)
  const on = checked ?? own
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented) return
        if (checked === undefined) setOwn(!on)
        onCheckedChange?.(!on)
      }}
      className={cn(
        HIT_AREA,
        'inline-flex h-8 w-13 shrink-0 items-center rounded-full',
        'transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard',
        'disabled:pointer-events-none disabled:opacity-40',
        on ? 'bg-violet' : 'bg-mist inset-ring-[1.5px] inset-ring-gray',
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-7 rounded-full bg-white shadow-knob',
          'motion-safe:transition-transform motion-safe:duration-(--dur-fast) motion-safe:ease-standard',
          on ? 'translate-x-5.5' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}
