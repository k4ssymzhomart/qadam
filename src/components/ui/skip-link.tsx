'use client'
import { useTranslations } from 'next-intl'

/** The end of a header that stands inside `#main`, as on every signed-in page: the link leads past it too. */
export const HeaderEnd = () => <span tabIndex={-1} data-header-end className="absolute outline-none" />

/** The first focusable element of every shell (docs/02 §5.1.7): hidden until focused, then an ink pill. */
export function SkipLink() {
  const t = useTranslations('ui')
  return (
    <a
      href="#main"
      onClick={(event) => {
        const headerEnd = document.querySelector<HTMLElement>('#main [data-header-end]')
        headerEnd?.focus() // of a hidden header, as on Home from 768 px, it takes no focus: then `#main` is right
        if (headerEnd && headerEnd === document.activeElement) event.preventDefault()
      }}
      data-testid="skip-link"
      data-surface="ink"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-(--z-skip) focus:inline-flex focus:min-h-12 focus:items-center focus:rounded-full focus:bg-ink focus:px-5 focus:text-label focus:font-semibold focus:text-white"
    >
      {t('skipLink')}
    </a>
  )
}
