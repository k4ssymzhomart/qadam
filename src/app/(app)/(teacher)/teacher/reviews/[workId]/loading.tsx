import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { Skeleton } from '@/components/ui/skeleton'

/** The words, the files and the panel in their places. */
export default async function ReviewLoading() {
  const t = await getTranslations('teacher.review')
  return (
    <FocusedPage phoneOnly>
      <AppHeader variant="pushed" title={t('title')} hideTitle titleInBar back="/teacher/reviews" />
      <div className="mx-auto flex w-full max-w-reading flex-col gap-8 px-page pt-2 max-[359px]:px-page-sm md:px-0 lg:hidden">
        <Skeleton variant="card" cardHeight={184} />
        <Skeleton variant="row" count={3} />
        <Skeleton count={4} />
      </div>
      <div className="hidden flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_25rem] lg:border-t lg:border-line xl:grid-cols-[20rem_minmax(0,1fr)_25rem]">
        <div className="hidden border-r border-line p-6 xl:block">
          <Skeleton variant="row" count={6} />
        </div>
        <div className="p-6">
          <Skeleton variant="card" cardHeight={600} />
        </div>
        <div className="border-l border-line p-6">
          <Skeleton variant="card" cardHeight={160} />
          <Skeleton variant="row" count={5} className="mt-8" />
        </div>
      </div>
    </FocusedPage>
  )
}
