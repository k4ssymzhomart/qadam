'use client'

import { useImperativeHandle, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'

type Own = {
  /** text-body; may hold links (they stay clickable, the rest of the row toggles the box). */
  label: ReactNode
  /** Shows a bar instead of the check through the DOM `indeterminate` property; `checked` is unchanged. */
  indeterminate?: boolean
  /** Layout only; applied to the row. */
  className?: string
}
/** Native checkbox props (checked, defaultChecked, onChange, name, value, required, data-testid, ref…). */
export type CheckboxProps = Own & Omit<ComponentProps<'input'>, keyof Own | 'type' | 'size' | 'children'>

/**
 * A real `<input type="checkbox">` (docs/02 §5.5.9) drawn as a 24 × 24 box; the whole row (min-h 44) is the target.
 * Client component only because `indeterminate` exists as a DOM property, not as an attribute.
 */
export function Checkbox({ label, indeterminate = false, className, ref, ...rest }: CheckboxProps) {
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => input.current as HTMLInputElement, [])

  // Every render: a click clears the DOM flag, so it is re-applied from the prop after the parent updates.
  useLayoutEffect(() => {
    if (input.current) input.current.indeterminate = indeterminate
  })

  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-3 text-body text-ink',
        'has-disabled:pointer-events-none has-disabled:opacity-40',
        className,
      )}
    >
      <span
        className={cn(
          'relative grid size-6 shrink-0 place-items-center rounded-check border-[1.5px] border-gray bg-white',
          'transition-colors duration-(--dur-fast) ease-standard',
          'has-checked:border-violet has-checked:bg-violet has-indeterminate:border-violet has-indeterminate:bg-violet',
          'has-aria-invalid:border-danger',
          'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)',
        )}
      >
        <input
          {...rest}
          ref={input}
          type="checkbox"
          className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-check opacity-0"
        />
        <Glyph
          name="check"
          size={16}
          className="col-start-1 row-start-1 hidden text-white peer-checked:block peer-indeterminate:hidden"
        />
        <Glyph name="minus" size={16} className="col-start-1 row-start-1 hidden text-white peer-indeterminate:block" />
      </span>
      <span className="min-w-0">{label}</span>
    </label>
  )
}
