'use client'

import { useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'
import { IconButton } from './icon-button'

type Own = {
  /** Names the number input (row label on the left). */
  label: ReactNode
  value?: number
  defaultValue?: number
  onChange?: (value: number) => void
  min?: number
  max?: number
  step?: number
  /** Shown after the value (e.g. hours or places) and linked to the input through aria-describedby. */
  unit?: ReactNode
  /** Layout only; applied to the root. */
  className?: string
}
/** Native input props (name, required, data-testid, ref…) go to the number input. */
export type StepperProps = Own & Omit<ComponentProps<'input'>, keyof Own | 'type' | 'size' | 'prefix' | 'children'>

/** With large text the buttons stay 44 px: on a phone they would leave no room for the number between them. */
const BUTTON = 'size-[min(2.75rem,44px)] *:size-[min(2.5rem,40px)]'

/** Places, hours and team size (docs/02 §5.5.7): [− IconButton] value + unit [+ IconButton] in a mist pill. */
export function Stepper({
  label,
  value,
  defaultValue,
  onChange,
  min,
  max,
  step = 1,
  unit,
  className,
  id: idProp,
  disabled,
  onBlur,
  ref,
  'aria-describedby': describedByProp,
  ...rest
}: StepperProps) {
  const t = useTranslations('ui')
  const autoId = useId()
  const id = idProp ?? `${autoId}-input`
  const unitId = `${autoId}-unit`
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => input.current as HTMLInputElement, [])

  const [own, setOwn] = useState(() => defaultValue ?? min ?? 0)
  const [draft, setDraft] = useState<string | null>(null)
  const [announced, setAnnounced] = useState('')
  const current = value ?? own
  const lo = min ?? Number.NEGATIVE_INFINITY
  const hi = max ?? Number.POSITIVE_INFINITY
  const atMin = current <= lo
  const atMax = current >= hi

  const clamp = (n: number) => Math.min(hi, Math.max(lo, n))
  const snap = (n: number) => {
    const base = min ?? 0
    return base + Math.round((n - base) / step) * step
  }

  function commit(next: number) {
    if (value === undefined) setOwn(next)
    if (next !== current) onChange?.(next)
  }

  function bump(direction: 1 | -1, e: MouseEvent<HTMLButtonElement>) {
    const next = clamp(snap(current) + direction * step)
    setDraft(null)
    commit(next)
    setAnnounced(typeof unit === 'string' ? `${next} ${unit}` : String(next))
    // A keyboard press that reaches a bound disables the focused button: keep focus on the field instead.
    if (e.detail === 0 && (next === lo || next === hi)) input.current?.focus()
  }

  function type(field: HTMLInputElement) {
    setDraft(field.value)
    const n = field.valueAsNumber
    if (Number.isFinite(n) && n >= lo && n <= hi) commit(n)
  }

  // Out-of-range or partial input is only corrected on blur, never while typing (docs/02 §9).
  function settle(text: string) {
    const n = Number(text.replace(',', '.'))
    const next = text.trim() !== '' && Number.isFinite(n) ? clamp(snap(n)) : current
    commit(next)
    setDraft(null)
    return next
  }

  function handleBlur(e: FocusEvent<HTMLInputElement>) {
    if (draft !== null) settle(draft)
    onBlur?.(e)
  }

  // On a slow line a number can be typed long before React runs; it is only in the DOM (as in SearchField)
  const adopt = useEffectEvent(() => {
    const field = input.current
    if (!field || field.value === String(current)) return
    if (document.activeElement === field) type(field)
    else field.value = String(settle(field.value))
  })
  useEffect(() => adopt(), [])

  return (
    <div
      className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2', disabled && 'opacity-50', className)}
    >
      {/* 6rem: where its words would be squeezed, the pill goes under them */}
      <label htmlFor={id} className="min-w-0 flex-[1_1_6rem] text-body text-ink">
        {label}
      </label>
      <div
        className={cn(
          // With very large text the pill is wider than a phone: then the field between the buttons gives way
          'flex min-h-14 max-w-full items-center gap-1 rounded-pill bg-mist px-1.5 py-1',
          'transition-shadow duration-(--dur-fast) ease-standard',
          'has-[input:focus]:inset-ring-2 has-[input:focus]:inset-ring-violet contrast-more:border contrast-more:border-gray',
        )}
      >
        <IconButton
          glyph="minus"
          variant="white"
          className={BUTTON}
          label={t('decrease')}
          aria-controls={id}
          disabled={disabled || atMin}
          onClick={(e) => bump(-1, e)}
        />
        {/* 3ch: where three figures and the unit do not fit beside each other, the unit goes under them */}
        <span className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-1">
          <input
            {...rest}
            ref={input}
            id={id}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            value={draft ?? String(current)}
            onChange={(e) => type(e.target)}
            onBlur={handleBlur}
            aria-describedby={[unit ? unitId : null, describedByProp].filter(Boolean).join(' ') || undefined}
            className={cn(
              'h-11 w-14 max-w-14 min-w-0 grow basis-[3ch] bg-transparent text-center text-heading text-ink tabular-nums focus:outline-hidden',
              '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
            )}
          />
          {unit && (
            <span id={unitId} className="text-label text-muted">
              {unit}
            </span>
          )}
        </span>
        <IconButton
          glyph="plus"
          variant="white"
          className={BUTTON}
          label={t('increase')}
          aria-controls={id}
          disabled={disabled || atMax}
          onClick={(e) => bump(1, e)}
        />
      </div>
      <span aria-live="polite" className="sr-only">
        {announced}
      </span>
    </div>
  )
}
