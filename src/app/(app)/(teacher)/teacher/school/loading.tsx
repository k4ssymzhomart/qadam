import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

/** The title stands at once; under it the row of views and the first group of whichever view opens. */
export default async function SchoolLoading() {
  const t = await getTranslations('nav')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="root" title={t('school')} />
      <div className="px-page pt-3 max-[359px]:px-page-sm lg:hidden">
        <Skeleton variant="card" cardHeight={36} />
        <Skeleton variant="row" count={5} className="mt-12" />
      </div>
      <div className="hidden px-page-lg pt-3 lg:block lg:max-w-app">
        <Skeleton variant="card" cardHeight={36} tone="white" className="w-panel" />
        <Skeleton variant="card" count={2} cardHeight={280} tone="white" className="mt-7 gap-6" />
      </div>
    </div>
  )
}
