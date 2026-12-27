import { PortfolioHeader } from '@/components/committee/portfolio-header'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { Skeleton } from '@/components/ui/skeleton'

/** The violet head is there at once, as wide and as high as it will be; the words and the sections follow. */
export default function StudentLoading() {
  return (
    <div className="lg:min-h-dvh lg:bg-mist lg:px-page-lg lg:py-12">
      <div data-surface="violet" className="relative isolate overflow-clip bg-violet pb-8 lg:hidden">
        <RepsPattern scale="md" />
        <PortfolioHeader />
        <div className="h-28 md:h-32" />
      </div>
      <div className="mx-auto w-full max-w-column px-page pt-6 max-[359px]:px-page-sm lg:hidden">
        <Skeleton className="gap-3" />
        <Skeleton variant="card" count={3} cardHeight={132} className="mt-10" />
      </div>
      <div className="mx-auto hidden max-w-app lg:block">
        <div className="relative isolate h-68 overflow-clip rounded-card bg-violet">
          <RepsPattern scale="lg" quiet="start" />
        </div>
        <div className="mt-6 grid grid-cols-3 gap-6">
          <Skeleton variant="card" count={2} cardHeight={280} tone="white" className="col-span-2 gap-6" />
          <Skeleton variant="card" count={2} cardHeight={200} tone="white" className="gap-6" />
        </div>
      </div>
    </div>
  )
}
