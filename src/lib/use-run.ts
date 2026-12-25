'use client'
import { unstable_rethrow } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useTransition } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { useToast } from '@/components/ui/toast'

type Pressed = { control: Element; section: Element | null; main: Element | null; path: string }

function whatWasPressed(): Pressed | null {
  const control = document.activeElement
  if (!control || control === document.body) return null
  return {
    control,
    section: control.closest('section'),
    main: document.querySelector('main'),
    path: window.location.pathname,
  }
}

function restoreFocus(pressed: Pressed | null) {
  if (!pressed || pressed.control.isConnected || document.activeElement !== document.body) return
  if (window.location.pathname !== pressed.path) return // another page has its own start
  const root = [pressed.section, pressed.main].find((el) => el?.isConnected)
  // Not the title of a closed sheet: on phones the language menu in the header comes before the h1
  const headings = [...(root?.querySelectorAll<HTMLElement>('h1, h2, h3') ?? [])]
  const heading = headings.find((h) => !h.closest('dialog:not([open])'))
  if (!heading) return
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
  heading.focus({ preventScroll: true })
}

/** The offline toast on the screen, whichever button asked for it: another one replaces it. */
let offlineToast = 0

/**
 * Runs Server Actions from an event handler: `[pending, run]`. Offline or on a lost connection the page stays and a
 * toast explains; a redirect from the action still navigates, after `onRedirect` (e.g. clearing a saved draft).
 */
export function useRun() {
  const [pending, start] = useTransition()
  const online = useOnline()
  const toast = useToast()
  const t = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const pressed = useRef<Pressed | null>(null)

  // When the pressed control has gone with its row, the keyboard goes on from the heading of that section. The cleanup
  // is for a row that takes this hook with it.
  useEffect(() => {
    if (!pending) restoreFocus(pressed.current)
  }, [pending])
  useEffect(() => () => void requestAnimationFrame(() => restoreFocus(pressed.current)), [])

  /** Resolves when the action has settled, also after a failure, so a `ConfirmSheet` can show its loading state. */
  const run = (action: () => Promise<void>, { onRedirect }: { onRedirect?: () => void } = {}): Promise<void> => {
    toast.dismissErrors() // what the last attempt left
    toast.dismiss(offlineToast)
    pressed.current = whatWasPressed()
    if (!online) {
      offlineToast = toast.show({ message: t('offlineAction') })
      return Promise.resolve()
    }
    return new Promise((settled) =>
      start(async () => {
        try {
          await action()
        } catch (error) {
          try {
            unstable_rethrow(error)
          } catch (navigation) {
            onRedirect?.()
            throw navigation
          }
          toast.show({ message: tErrors('generic'), tone: 'error' })
        } finally {
          settled()
        }
      }),
    )
  }
  return [pending, run] as const
}
