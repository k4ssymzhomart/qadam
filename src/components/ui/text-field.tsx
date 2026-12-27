'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useId, useState, type ChangeEvent, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'

type Own = {
  /** Always visible above the field; the placeholder never replaces it. */
  label: ReactNode
  hint?: ReactNode
  /** Replaces the hint, sets aria-invalid and is linked through aria-describedby. */
  error?: ReactNode
  /** Appends ui.optional to the label. */
  optional?: boolean
  /** `xl`: one question per screen (onboarding). */
  size?: 'md' | 'xl'
  prefix?: ReactNode
  suffix?: ReactNode
  /** Soft character limit: shows `length / counter`, turns danger-ink past it; the input itself is not capped. */
  counter?: number
  /** Layout only (margin, width, grid placement); applied to the root. */
  className?: string
}
/** Native input props (type, inputMode, autoComplete, enterKeyHint, name, data-testid, ref…) go to the input. */
export type TextFieldProps = Own & Omit<ComponentProps<'input'>, keyof Own | 'children'>

const BOX = { md: 'min-h-14', xl: 'min-h-15' } as const
const VALUE = { md: 'text-body', xl: 'text-heading' } as const
/** Debounce for the polite counter announcement, so screen readers are not flooded on every keystroke. */
const ANNOUNCE_DELAY_MS = 1000

/** Fammy text field (docs/02 §5.5.1): label above, mist box, 2 px inset violet border on focus. */
export function TextField({
  label,
  hint,
  error,
  optional,
  size = 'md',
  prefix,
  suffix,
  counter,
  className,
  id: idProp,
  type = 'text',
  disabled,
  readOnly,
  value,
  defaultValue,
  onChange,
  ref,
  'aria-describedby': describedByProp,
  'aria-invalid': invalidProp,
  ...rest
}: TextFieldProps) {
  const t = useTranslations('ui')
  const autoId = useId()
  const id = idProp ?? `${autoId}-input`
  const ids = {
    message: `${autoId}-message`,
    counter: `${autoId}-counter`,
    prefix: `${autoId}-prefix`,
    suffix: `${autoId}-suffix`,
  }
  const [revealed, setRevealed] = useState(false)
  const [typedLength, setTypedLength] = useState(() => String(defaultValue ?? '').length)
  const length = value !== undefined ? String(value).length : typedLength
  const [spoken, setSpoken] = useState(length)

  useEffect(() => {
    if (counter === undefined || length === spoken) return
    const timer = setTimeout(() => setSpoken(length), ANNOUNCE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [counter, length, spoken])

  const isPassword = type === 'password'
  const isDateTime = type === 'date' || type === 'time'
  // A revealed password is a text input: keep iOS from capitalising or correcting it (callers can override).
  const passwordDefaults = isPassword
    ? ({ autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const)
    : {}
  const message = error ?? hint
  const describedBy =
    [
      prefix ? ids.prefix : null,
      suffix ? ids.suffix : null,
      message ? ids.message : null,
      counter !== undefined ? ids.counter : null,
      describedByProp,
    ]
      .filter(Boolean)
      .join(' ') || undefined

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    if (value === undefined) setTypedLength(e.target.value.length)
    onChange?.(e)
  }

  return (
    <div className={cn('flex flex-col', disabled && 'opacity-50', className)}>
      <label htmlFor={id} className="mb-2 text-small text-muted">
        {label}
        {optional && <> {t('optional')}</>}
      </label>
      <div
        className={cn(
          'relative flex items-center rounded-field transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard',
          'contrast-more:border contrast-more:border-gray',
          BOX[size],
          readOnly ? 'bg-transparent' : 'bg-mist has-[input:focus]:bg-white',
          error
            ? 'inset-ring-2 inset-ring-danger'
            : 'has-[input:focus]:inset-ring-2 has-[input:focus]:inset-ring-violet',
        )}
      >
        {prefix && (
          <span id={ids.prefix} className={cn('shrink-0 pl-4 text-muted', VALUE[size])}>
            {prefix}
          </span>
        )}
        <input
          {...passwordDefaults}
          {...rest}
          ref={ref}
          id={id}
          type={isPassword && revealed ? 'text' : type}
          disabled={disabled}
          readOnly={readOnly}
          value={value}
          defaultValue={defaultValue}
          onChange={handleChange}
          aria-invalid={error ? true : invalidProp}
          aria-describedby={describedBy}
          className={cn(
            'min-w-0 flex-1 self-stretch bg-transparent text-ink placeholder:text-gray focus:outline-hidden',
            'disabled:cursor-default',
            BOX[size],
            VALUE[size],
            prefix ? 'pl-1.5' : 'pl-4',
            suffix || readOnly || isPassword ? 'pr-1.5' : 'pr-4',
            isDateTime && 'appearance-none [&::-webkit-date-and-time-value]:text-left',
            // Safari writes today's date into an empty field, and makes it paler or darker than the text by the colour
            // behind it, however transparent: `transparent` is an invisible black, this an invisible white
            isDateTime && 'bg-[rgb(255_255_255/0)]',
          )}
        />
        {suffix && (
          <span id={ids.suffix} className={cn('shrink-0 pr-4 text-muted', VALUE[size])}>
            {suffix}
          </span>
        )}
        {readOnly && <Glyph name="lock" size={20} className="mr-4 shrink-0 text-gray" />}
        {isPassword && !readOnly && (
          <IconButton
            glyph={revealed ? 'eye-off' : 'eye'}
            label={revealed ? t('hidePassword') : t('showPassword')}
            pressed={revealed}
            disabled={disabled}
            onClick={() => setRevealed((r) => !r)}
            className="mr-1.5"
          />
        )}
      </div>
      {(message || counter !== undefined) && (
        <div className="mt-1.5 flex flex-wrap items-start gap-x-3">
          {error ? (
            <p
              id={ids.message}
              className="flex max-w-full flex-1 basis-[min-content] items-start gap-1.5 text-small text-danger-ink"
            >
              <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
              <span className="min-w-0 wrap-break-word">{error}</span>
            </p>
          ) : hint ? (
            <p id={ids.message} className="max-w-full flex-1 basis-[min-content] wrap-break-word text-small text-muted">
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
              <span id={ids.counter} aria-live="polite" className="sr-only">
                {spoken} / {counter}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
