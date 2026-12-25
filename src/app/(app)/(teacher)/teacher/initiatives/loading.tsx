import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

/** The segments, the button and the rows of the first section in their final sizes. */
export default async function TeacherInitiativesLoading() {
  const t = await getTranslations('nav')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="root" title={t('events')} />
      <div className="flex flex-col gap-3 px-page pt-1 max-[359px]:px-page-sm lg:hidden">
        <Skeleton variant="card" cardHeight={44} />
        <Skeleton variant="row" count={4} className="mt-24" />
      </div>
      <div className="hidden px-page-lg pt-3 lg:block">
        <Skeleton variant="card" cardHeight={44} tone="white" className="w-90" />
        <Skeleton variant="card" count={2} cardHeight={280} tone="white" className="mt-6 gap-6" />
      </div>
    </div>
  )
}
