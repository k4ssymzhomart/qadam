import { Skeleton } from '@/components/ui/skeleton'

/** The board before its data: date and status, the segments, the search and a few rows. */
export function AttendanceSkeleton() {
  return (
    <div className="px-page pb-6 lg:grid lg:max-w-app lg:grid-cols-3 lg:gap-x-10 lg:px-page-lg lg:pt-4 max-[359px]:px-page-sm">
      <div className="lg:col-start-3 lg:row-start-1">
        <Skeleton />
      </div>
      <div className="flex flex-col gap-4 pt-6 lg:col-span-2 lg:col-start-1 lg:row-start-1 lg:pt-0">
        <Skeleton variant="card" cardHeight={44} />
        <Skeleton variant="card" cardHeight={48} />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
        <Skeleton variant="row" />
      </div>
    </div>
  )
}
