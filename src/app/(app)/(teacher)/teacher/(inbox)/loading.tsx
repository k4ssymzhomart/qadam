import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

/** The button and the first rows on a phone, the cards of the bento from 1200 px (docs/02 §7.17, §6.6). */
export default function TeacherInboxLoading() {
  const t = useTranslations('teacher.inbox')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="root" title={t('title')} hideTitle />
      <div className="px-page max-[359px]:px-page-sm lg:px-page-lg">
        <div className="mx-auto max-w-app">
          <h1 className="pt-2 text-title md:pt-8 lg:pt-10 lg:pb-1 lg:text-title-xl">{t('title')}</h1>
          <div className="lg:hidden">
            <Skeleton variant="card" cardHeight={56} className="mt-4 md:hidden" />
            <Skeleton variant="row" count={4} className="mt-12" />
          </div>
          <div className="mt-6 hidden grid-cols-3 gap-6 lg:grid">
            <Skeleton variant="card" count={2} cardHeight={260} tone="white" className="col-span-2 gap-6" />
            <Skeleton variant="card" count={2} cardHeight={260} tone="white" className="gap-6" />
          </div>
        </div>
      </div>
    </div>
  )
}
