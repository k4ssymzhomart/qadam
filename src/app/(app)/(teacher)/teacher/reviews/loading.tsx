import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { MasterDetail } from '@/components/shell/master-detail'
import { Skeleton } from '@/components/ui/skeleton'

/** The segments, the filters and the first rows in their final places. */
export default async function ReviewQueueLoading() {
  const t = await getTranslations('teacher.review')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="root" title={t('title')} />
      <MasterDetail filters={<Skeleton variant="card" cardHeight={560} tone="white" />}>
        <div className="flex flex-col gap-3 px-page pt-1 max-[359px]:px-page-sm lg:hidden">
          <Skeleton variant="card" cardHeight={44} className="md:w-105" />
          <Skeleton variant="row" count={5} className="mt-20 md:mt-10" />
        </div>
        <div className="hidden lg:block">
          <Skeleton variant="card" cardHeight={44} tone="white" className="w-105" />
          <Skeleton variant="card" cardHeight={516} tone="white" className="mt-6" />
        </div>
      </MasterDetail>
    </div>
  )
}
