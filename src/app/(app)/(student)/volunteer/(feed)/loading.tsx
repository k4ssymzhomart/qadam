import { Skeleton } from '@/components/ui/skeleton'
import { FeedHeader, FeedPage } from '@/features/volunteer/components/feed-header'

const CARDS = 'grid content-start gap-3 md:grid-cols-2 lg:gap-6 xl:grid-cols-3'

/** The segments, the search and the first cards in their final sizes. */
export default function VolunteerLoading() {
  return (
    <FeedPage>
      <FeedHeader />
      <div className="flex flex-col gap-3 px-page pt-1 max-[359px]:px-page-sm lg:hidden">
        <Skeleton variant="card" cardHeight={44} />
        <Skeleton variant="card" cardHeight={48} className="md:hidden" />
        <Skeleton variant="card" count={4} cardHeight={176} className={`mt-14 ${CARDS}`} />
      </div>
      <div className="hidden pt-3 lg:block">
        <Skeleton variant="card" cardHeight={48} tone="white" className="mb-6" />
        <div className="flex gap-6">
          <Skeleton variant="card" cardHeight={560} tone="white" className="w-70 shrink-0" />
          <Skeleton variant="card" count={6} cardHeight={176} tone="white" className={`min-w-0 flex-1 ${CARDS}`} />
        </div>
      </div>
    </FeedPage>
  )
}
