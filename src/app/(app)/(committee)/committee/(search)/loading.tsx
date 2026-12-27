import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

/** The search, the filters and the first students in their final sizes. */
export default async function CommitteeLoading() {
  const t = await getTranslations('committee')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="root" onMist title={t('title')} />
      <div className="flex flex-col gap-3 px-page pt-1 max-[359px]:px-page-sm lg:hidden">
        <Skeleton variant="card" cardHeight={48} />
        <Skeleton variant="card" count={4} cardHeight={236} className="mt-20 grid content-start gap-3 md:grid-cols-2" />
      </div>
      <div className="hidden px-page-lg pt-3 lg:block">
        <Skeleton variant="card" cardHeight={48} tone="white" className="mb-6" />
        <div className="flex gap-6">
          <Skeleton variant="card" cardHeight={560} tone="white" className="w-70 shrink-0" />
          <Skeleton variant="card" cardHeight={560} tone="white" className="mt-15 min-w-0 flex-1" />
        </div>
      </div>
    </div>
  )
}
