'use client'

import { useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'

type Own = {
  /** min-h 48 / 56 */
  size?: 'md' | 'lg'
  value?: string
  defaultValue?: string
  /** Every keystroke. */
  onChange?: (value: string) => void
  /** 300 ms after typing stops; immediately on clear and on submit. Never repeats the same value. */
  onDebouncedChange?: (value: string) => void
  /** Enter or the keyboard's search key. */
  onSubmit?: (value: string) => void
  /** Announced politely as ui.found once results arrive. */
  resultCount?: number
  /** e.g. a filter IconButton */
  trailing?: ReactNode
  /** Layout only; applied to the form. */
  className?: string
}
/** Native input props (name, placeholder, autoFocus, aria-label, data-testid, ref…) go to the input. */
export type SearchFieldProps = Own & Omit<ComponentProps<'input'>, keyof Own | 'type' | 'children' | 'prefix'>

const DEBOUNCE_MS = 300
const BOX = { md: 'min-h-12 rounded-full', lg: 'min-h-14 rounded-pill' } as const

/** Fammy composer as a search pill (docs/02 §5.5.4): `<form role="search">`, clear button, debounced value. */
export function SearchField({
  size = 'md',
  value,
  defaultValue,
  onChange,
  onDebouncedChange,
  onSubmit,
  resultCount,
  trailing,
  className,
  ref,
  'aria-label': ariaLabel,
  ...rest
}: SearchFieldProps) {
  const t = useTranslations('ui')
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => input.current as HTMLInputElement, [])
  const [typed, setTyped] = useState(defaultValue ?? '')
  const query = value ?? typed
  const lastSent = useRef(query)

  function send(next: string) {
    if (next === lastSent.current) return
    lastSent.current = next
    onDebouncedChange?.(next)
  }
  const sendLater = useEffectEvent((next: string) => send(next))

  useEffect(() => {
    if (query === lastSent.current) return
    const timer = setTimeout(() => sendLater(query), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query])

  function update(next: string) {
    if (value === undefined) setTyped(next)
    onChange?.(next)
  }

  // A slow phone shows the field long before React runs; what was typed, pasted or dictated by then is only in the DOM
  const adopt = useEffectEvent(() => {
    const early = input.current!.value
    if (early !== query) update(early)
  })
  useEffect(() => adopt(), [])

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    send(query)
    onSubmit?.(query)
  }

  function clear() {
    update('')
    send('')
    input.current?.focus()
  }

  return (
    <form role="search" onSubmit={handleSubmit} className={className}>
      <div
        className={cn(
          'flex items-center bg-mist transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard',
          'has-[input:focus]:bg-white has-[input:focus]:inset-ring-2 has-[input:focus]:inset-ring-violet',
          'contrast-more:border contrast-more:border-gray',
          BOX[size],
        )}
      >
        <Glyph name="search" size={20} className="ml-4 shrink-0 text-muted" />
        <input
          autoComplete="off"
          {...rest}
          ref={input}
          type="search"
          enterKeyHint="search"
          aria-label={ariaLabel ?? t('search')}
          value={query}
          onChange={(e: ChangeEvent<HTMLInputElement>) => update(e.target.value)}
          className={cn(
            'min-w-0 flex-1 self-stretch appearance-none bg-transparent pl-2 text-body text-ink placeholder:text-gray',
            'focus:outline-hidden [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none',
            query || trailing ? 'pr-1' : 'pr-4',
            // A placeholder longer than the field fades out: browsers show no ellipsis while the field has the focus
            'placeholder-shown:mask-r-from-[calc(100%-1rem)] placeholder-shown:pr-0',
          )}
        />
        {(query || trailing) && (
          <div className="flex shrink-0 items-center pr-1">
            {query && <IconButton glyph="close" size="sm" label={t('clear')} onClick={clear} />}
            {trailing}
          </div>
        )}
      </div>
      <span role="status" className="sr-only">
        {resultCount !== undefined ? t('found', { n: resultCount }) : null}
      </span>
    </form>
  )
}
