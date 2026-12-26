import { Skeleton } from '@/components/ui/skeleton'
import { ExploreHero } from '@/features/explore/components/explore-hero'

/**
 * The words are there at once; chips, search and the first cards in their final sizes. They come after 300 ms and take no
 * place before: the list is never lower than the screen, here and on the page, or the footer would jump out of it.
 */
export default function ExploreLoading() {
  return (
    <div className="min-h-dvh">
      <ExploreHero />
      <div className="mx-auto flex max-w-landing flex-col gap-3 px-page pt-5 pb-16 max-[359px]:px-page-sm lg:px-page-lg lg:pt-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:justify-between lg:gap-6">
          <Skeleton variant="card" cardHeight={44} className="lg:w-120" />
          <Skeleton variant="card" cardHeight={48} className="lg:w-90" />
        </div>
        <Skeleton
          variant="card"
          count={6}
          cardHeight={176}
          className="mt-14 grid content-start gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-6"
        />
      </div>
    </div>
  )
}
