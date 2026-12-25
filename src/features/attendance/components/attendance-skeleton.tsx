'use client'
import { usePathname } from 'next/navigation'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/cn'

/** The board before its data, each block as tall as what comes: title, date, who came, segments, search and rows. */
export function AttendanceSkeleton() {
  // The scanner shows no counts here, and from 1200 px its title stands beside the list
  const atDoor = usePathname() === '/scan'
  return (
    <>
      {/* the large title of `AppHeader` */}
      <div className={cn('px-page py-2 lg:px-page-lg lg:pt-10 max-[359px]:px-page-sm', atDoor && 'lg:hidden')}>
        <Skeleton variant="card" cardHeight={36} className="w-3/5 lg:hidden" />
        <Skeleton variant="card" cardHeight={52} className="hidden w-2/5 lg:flex" />
      </div>
      <div className="px-page pb-6 lg:grid lg:max-w-app lg:grid-cols-3 lg:gap-x-10 lg:px-page-lg lg:pt-4 max-[359px]:px-page-sm">
        <div className="flex flex-col gap-4 lg:col-start-3 lg:row-start-1">
          <Skeleton count={1} className="h-6.5 justify-center" />
          {!atDoor && <Skeleton variant="card" cardHeight={84} />}
        </div>
        <div className="flex flex-col gap-4 pt-6 lg:col-span-2 lg:col-start-1 lg:row-start-1 lg:pt-0">
          <Skeleton variant="card" cardHeight={44} />
          <Skeleton variant="card" cardHeight={48} />
          <Skeleton variant="row" count={7} />
        </div>
      </div>
    </>
  )
}
