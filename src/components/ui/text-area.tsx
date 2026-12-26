'use client'

import { useTranslations } from 'next-intl'
import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'

type Own = {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  optional?: boolean
  /** Soft character limit: shows `length / counter` (e.g. 120 / 5000), turns danger-ink past it; not a hard cap. */
  counter?: number
  /** Layout only; applied to the root. */
  className?: string
}
/** Native textarea props (name, rows, placeholder, data-testid, ref…) go to the textarea. */
export type TextAreaProps = Own & Omit<ComponentProps<'textarea'>, keyof Own | 'children'>

const ANNOUNCE_DELAY_MS = 1000

/** Grows with its content between the CSS min (120) and max (320) height, then scrolls. */
function fit(el: HTMLTextAreaElement) {
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`
}

/** Fammy text area (docs/02 §5.5.2): TextField tokens, grows from 120 to 320 px, polite character counter. */
export function TextArea({
  label,
  hint,
  error,
  optional,
  counter,
  className,
  id: idProp,
  disabled,
  readOnly,
  value,
  defaultValue,
  onChange,
  ref,
  'aria-describedby': describedByProp,
  'aria-invalid': invalidProp,
  ...rest
}: TextAreaProps) {
  const t = useTranslations('ui')
  const autoId = useId()
  const id = idProp ?? `${autoId}-input`
  const messageId = `${autoId}-message`
  const counterId = `${autoId}-counter`
  const area = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => area.current as HTMLTextAreaElement, [])

  const [typedLength, setTypedLength] = useState(() => String(defaultValue ?? '').length)
  const length = value !== undefined ? String(value).length : typedLength
  const [spoken, setSpoken] = useState(length)

  // Fit on mount (prefilled text) and whenever a controlled value changes from outside (e.g. inserted templates).
  useLayoutEffect(() => {
    if (area.current) fit(area.current)
  }, [value])

  useEffect(() => {
    if (counter === undefined || length === spoken) return
    const timer = setTimeout(() => setSpoken(length), ANNOUNCE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [counter, length, spoken])

  const message = error ?? hint
  const describedBy =
    [message ? messageId : null, counter !== undefined ? counterId : null, describedByProp].filter(Boolean).join(' ') ||
    undefined

  function handleChange(e: ChangeEvent<HTMLTextAreaElement>) {
    if (value === undefined) setTypedLength(e.target.value.length)
    fit(e.target)
    onChange?.(e)
  }

  return (
    <div className={cn('flex flex-col', disabled && 'opacity-50', className)}>
      <label htmlFor={id} className="mb-2 text-small text-muted">
        {label}
        {optional && <> {t('optional')}</>}
      </label>
      <textarea
        {...rest}
        ref={area}
        id={id}
        disabled={disabled}
        readOnly={readOnly}
        value={value}
        defaultValue={defaultValue}
        onChange={handleChange}
        aria-invalid={error ? true : invalidProp}
        aria-describedby={describedBy}
        className={cn(
          'block max-h-80 min-h-30 w-full resize-none overflow-y-auto rounded-field p-4 text-body text-ink',
          'placeholder:text-gray focus:outline-hidden disabled:cursor-default',
          'transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard',
          'contrast-more:border contrast-more:border-gray',
          readOnly ? 'bg-transparent' : 'bg-mist focus:bg-white',
          error ? 'inset-ring-2 inset-ring-danger' : 'focus:inset-ring-2 focus:inset-ring-violet',
        )}
      />
      {(message || counter !== undefined) && (
        <div className="mt-1.5 flex flex-wrap items-start gap-x-3">
          {error ? (
            <p
              id={messageId}
              className="flex flex-1 basis-[min-content] items-start gap-1.5 text-small text-danger-ink"
            >
              <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
              <span>{error}</span>
            </p>
          ) : hint ? (
            <p id={messageId} className="flex-1 basis-[min-content] text-small text-muted">
              {hint}
            </p>
          ) : (
            <span className="flex-1" />
          )}
          {counter !== undefined && (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  'ml-auto shrink-0 text-small tabular-nums', // with large text it goes under the hint
                  length > counter ? 'text-danger-ink' : 'text-muted',
                )}
              >
                {length} / {counter}
              </span>
              <span id={counterId} aria-live="polite" className="sr-only">
                {spoken} / {counter}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
