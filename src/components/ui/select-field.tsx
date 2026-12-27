'use client'
import { useTranslations } from 'next-intl'
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { searchWords } from '@/lib/search-words'
import { Glyph } from './glyph'
import { OptionRow } from './option-row'
import { SearchField } from './search-field'
import { Sheet } from './sheet'

export type SelectOption = {
  value: string
  label: string
  description?: string
  art?: ArtName
  /** In the list, so that nobody looks for it, but not to be chosen; `description` says why */
  disabled?: boolean
}

type SelectFieldProps = {
  label: string
  options: SelectOption[]
  value?: string
  onChange: (value: string) => void
  placeholder?: string
  hint?: ReactNode
  error?: ReactNode
  optional?: boolean
  /** submitted with a form through a hidden input */
  name?: string
  disabled?: boolean
  className?: string
  /** Of the button, e.g. for a link in `ErrorSummary` */
  id?: string
  'data-testid'?: string
}

const SEARCH_FROM = 9 // docs/02 §5.5.5: a SearchField on top when there are more than 8 options

/** Looks like a TextField with a chevron; opens a Sheet (a Dialog from 768 px) of radio OptionRows (docs/02 §5.5.5). */
export function SelectField({
  label,
  options,
  value,
  onChange,
  placeholder,
  hint,
  error,
  optional,
  name,
  disabled,
  className,
  ...rest
}: SelectFieldProps) {
  const t = useTranslations('ui')
  const id = useId()
  const [open, setOpen] = useState(false)
  const [used, setUsed] = useState(false)
  const [query, setQuery] = useState('')
  const selected = options.find((o) => o.value === value)
  const filtered = useMemo(() => {
    const words = searchWords(query.toLocaleLowerCase())
    return options.filter((o) => words.every((word) => o.label.toLocaleLowerCase().includes(word)))
  }, [options, query])
  const field = useRef<HTMLButtonElement>(null)
  const byArrow = useRef(false)
  /** Reached with the arrow keys and not confirmed yet: Esc leaves the field as it was. */
  const [marked, setMarked] = useState<string>()
  const choose = (next: string) => {
    if (!open) return // a second tap while the list slides out
    onChange(next)
    setMarked(next)
    setOpen(false)
    setQuery('')
  }
  // The arrow keys of a radio group choose as they move, so they must not close the list; Enter and Space confirm.
  function onListKey(e: KeyboardEvent<HTMLElement>) {
    byArrow.current = e.key.startsWith('Arrow')
    if (e.key !== 'Enter' && e.key !== ' ') return
    if (!(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    choose(e.target.value)
  }
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <span id={`${id}-label`} className="text-small text-muted">
        {label}
        {optional && ` ${t('optional')}`}
      </span>
      <button
        ref={field}
        type="button"
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-describedby={describedBy}
        data-invalid={error ? true : undefined}
        disabled={disabled}
        onClick={() => {
          setUsed(true)
          setMarked(undefined)
          setOpen(true)
        }}
        className={cn(
          'flex min-h-14 w-full items-center justify-between gap-3 rounded-field bg-mist px-4 text-left text-body',
          'disabled:opacity-50 contrast-more:ring-1 contrast-more:ring-gray contrast-more:ring-inset',
          error && 'ring-2 ring-danger ring-inset',
        )}
        {...rest}
      >
        <span id={`${id}-value`} className={cn('min-w-0 flex-1 wrap-break-word', !selected && 'text-muted')}>
          {selected?.label ?? placeholder}
        </span>
        <Glyph name="chevron-down" size={20} className="shrink-0 text-gray" />
      </button>
      {name && <input type="hidden" name={name} value={value ?? ''} />}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-small text-danger-ink">
          <Glyph name="alert" size={16} />
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-small text-muted">
            {hint}
          </p>
        )
      )}
      {/* In <body>: the search is a form of its own, and a form must not sit inside the form this field belongs to */}
      {used &&
        createPortal(
          <div className="contents" onSubmit={(e) => e.stopPropagation()}>
            <Sheet
              open={open}
              onClose={() => setOpen(false)}
              onAfterClose={() => field.current?.focus()} // Safari gives a tapped button no focus to return to
              title={label}
              size={options.length >= SEARCH_FROM ? 'tall' : 'auto'}
            >
              {options.length >= SEARCH_FROM && (
                <SearchField
                  value={query}
                  onChange={setQuery}
                  resultCount={query ? filtered.length : undefined}
                  placeholder={t('search')}
                  className="mb-3"
                />
              )}
              {filtered.length === 0 && <p className="py-2 text-body text-muted">{t('nothingFound')}</p>}
              <fieldset className="flex flex-col gap-2" onKeyDown={onListKey} onKeyUp={() => (byArrow.current = false)}>
                <legend className="sr-only">{label}</legend>
                {filtered.map((o) => (
                  <OptionRow
                    key={o.value}
                    type="radio"
                    name={`${id}-options`}
                    label={o.label}
                    description={o.description}
                    art={o.art}
                    disabled={o.disabled}
                    inputValue={o.value}
                    checked={o.value === (marked ?? value)}
                    onChange={() => open && setMarked(o.value)}
                    onClick={() => !byArrow.current && choose(o.value)}
                  />
                ))}
              </fieldset>
            </Sheet>
          </div>,
          document.body,
        )}
    </div>
  )
}
