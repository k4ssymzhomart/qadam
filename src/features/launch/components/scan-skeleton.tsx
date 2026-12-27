'use client'
import { useSearchParams } from 'next/navigation'
import { Skeleton } from '@/components/ui/skeleton'
import { AttendanceSkeleton } from '@/features/attendance/components/attendance-skeleton'

/** `/scan` before it knows who is there: the list of the action in the address, else what the scanner first shows. */
export function ScanSkeleton() {
  if (useSearchParams().has('initiative')) return <AttendanceSkeleton />
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--header-h))] w-full max-w-column flex-col px-page pb-6 max-[389px]:px-page-sm">
      <div className="flex flex-1 flex-col items-center justify-center gap-8">
        <Skeleton variant="card" cardHeight={148} className="w-37" />
        <Skeleton className="w-full items-center" />
      </div>
      <Skeleton variant="card" cardHeight={56} />
    </div>
  )
}
