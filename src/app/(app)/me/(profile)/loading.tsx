import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { Skeleton } from '@/components/ui/skeleton'

/** The hero, the name, the card, the button and the rows where the page puts them (docs/02 §7.14). */
export default function ProfileLoading() {
  const t = useTranslations()
  return (
    <div className="lg:min-h-dvh lg:bg-mist lg:px-page-lg lg:py-12">
      <div className="lg:mx-auto lg:max-w-app">
        <div
          data-surface="violet"
          className="relative isolate overflow-clip bg-violet pb-8 lg:min-h-68 lg:rounded-card lg:pb-0"
        >
          <RepsPattern scale="md" className="lg:hidden" />
          <RepsPattern scale="lg" quiet="start" className="hidden lg:block" />
          <AppHeader
            variant="root"
            tone="violet"
            title={t('nav.profile')}
            hideTitle
            settings={{ href: '/me/settings', label: t('settings.title') }}
          />
          {/* the avatar */}
          <div aria-hidden="true" className="h-28 md:h-32 lg:hidden" />
        </div>
        <div className="flex flex-col gap-6 px-page pt-6 pb-10 max-lg:mx-auto max-lg:max-w-column lg:px-0">
          <Skeleton className="lg:hidden" />
          <div className="flex flex-col gap-4 lg:hidden">
            <Skeleton variant="card" count={1} cardHeight={176} />
            {/* «Скачать портфолио» */}
            <Skeleton variant="card" count={1} cardHeight={56} />
          </div>
          <Skeleton variant="row" count={4} className="lg:hidden" />
          <Skeleton
            variant="card"
            count={3}
            tone="white"
            cardHeight={360}
            className="max-lg:hidden lg:grid lg:grid-cols-3 lg:gap-6"
          />
          {/* «Медали» */}
          <Skeleton variant="card" count={1} tone="white" cardHeight={358} className="max-lg:hidden" />
        </div>
      </div>
    </div>
  )
}
