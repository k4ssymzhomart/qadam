import { useTranslations } from 'next-intl'

/** The first focusable element of every shell (docs/02 §5.1.7): hidden until focused, then an ink pill. */
export function SkipLink() {
  const t = useTranslations('ui')
  return (
    <a
      href="#main"
      data-testid="skip-link"
      data-surface="ink"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-(--z-skip) focus:inline-flex focus:min-h-12 focus:items-center focus:rounded-full focus:bg-ink focus:px-5 focus:text-label focus:font-semibold focus:text-white"
    >
      {t('skipLink')}
    </a>
  )
}
