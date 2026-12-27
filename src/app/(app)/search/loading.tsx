import { useTranslations } from 'next-intl'

/** The field and «Отмена» where the page puts them (docs/02 §7.34). */
export default function SearchLoading() {
  const t = useTranslations('ui')
  return (
    <div className="mx-auto w-full max-w-reading" aria-busy="true">
      <div
        aria-hidden="true"
        className="flex flex-wrap items-center gap-x-1 px-page pt-[calc(var(--safe-top)+0.5rem)] max-[359px]:px-page-sm md:pt-6 lg:pt-10"
      >
        <div className="min-h-14 min-w-0 flex-[1_1_10rem] rounded-pill bg-mist" />
        <span className="-mr-3 px-4 text-label text-muted">{t('cancel')}</span>
      </div>
      <span className="sr-only">{t('loading')}</span>
    </div>
  )
}
