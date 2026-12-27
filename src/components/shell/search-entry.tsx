'use client'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent } from 'react'
import { IconButton } from '@/components/ui/icon-button'

const SEARCH = '/search'
/** The id of the field of /search */
export const SEARCH_FIELD = 'search-field'

/** On /search itself there is nothing to open: the field takes the keyboard, with what stands in it chosen. */
function focusField(): boolean {
  const field = document.getElementById(SEARCH_FIELD)
  if (!(field instanceof HTMLInputElement)) return false
  field.focus()
  field.select()
  return true
}

/** «Поиск» in the bars of every role (docs/01 §4.5): in the header on a phone, in the rail from 768 px. */
export function SearchButton({ variant = 'plain' }: { variant?: 'plain' | 'onViolet' }) {
  const t = useTranslations('ui')
  const pathname = usePathname()
  return (
    <IconButton
      glyph="search"
      label={t('search')}
      variant={variant}
      href={SEARCH}
      aria-keyshortcuts="Control+K Meta+K"
      onNavigate={(event) => {
        if (pathname === SEARCH && focusField()) event.preventDefault()
      }}
      data-testid="search-button"
    />
  )
}

const TYPED_IN = 'textarea, input:not([type=radio], [type=checkbox])'
/** On a Mac Ctrl and K cut the rest of the line that is being typed. */
const cutsLine = (event: KeyboardEvent) =>
  event.ctrlKey &&
  /Mac/.test(navigator.platform) &&
  event.target instanceof HTMLElement &&
  (event.target.isContentEditable || event.target.matches(TYPED_IN))

/** Ctrl or ⌘ and K (docs/01 §4.5). Not over a sheet, and not in a form that has taken the navigation away. */
export function SearchShortcut() {
  const router = useRouter()
  const open = useEffectEvent((event: KeyboardEvent) => {
    // `code`: with Russian or Kazakh letters on the keys `key` is «л»
    if (!(event.ctrlKey || event.metaKey) || (event.code !== 'KeyK' && event.key.toLowerCase() !== 'k')) return
    if (event.altKey || event.shiftKey || event.defaultPrevented || cutsLine(event)) return
    if (document.querySelector('dialog[open], [data-focused-page]')) return
    event.preventDefault() // the browser would go to its own address bar
    if (!event.repeat && !focusField()) router.push(SEARCH)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => open(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
  return null
}
