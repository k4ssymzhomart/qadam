import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { Skeleton } from '@/components/ui/skeleton'

/** The title or the violet strip at once, then cards as high as they will be. */
export default async function ShortlistLoading() {
  const t = await getTranslations('nav')
  return (
    <div className="lg:min-h-dvh lg:bg-mist lg:px-page-lg lg:py-12">
      <div className="lg:hidden">
        <AppHeader variant="root" title={t('shortlist')} />
        <Skeleton
          variant="card"
          count={4}
          cardHeight={236}
          className="mt-8 grid content-start gap-3 px-page max-[359px]:px-page-sm md:grid-cols-2"
        />
      </div>
      <div className="mx-auto hidden max-w-app lg:block">
        <div className="relative isolate h-30 overflow-clip rounded-card bg-violet">
          <RepsPattern scale="lg" quiet="start" />
        </div>
        <Skeleton variant="card" count={3} cardHeight={248} tone="white" className="mt-6 grid grid-cols-3 gap-6" />
      </div>
    </div>
  )
}
