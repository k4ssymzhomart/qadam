import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'
import { HackathonBuilderSkeleton } from '@/features/hackathons/components/hackathon-builder-skeleton'
import { ByAddress } from '@/features/hackathons/components/loading-by-address'

/** `loading.tsx` does not know the address, and the form looks like nothing on the list. */
export default function TeacherHackathonsLoading() {
  return (
    <ByAddress
      list={<ListSkeleton />}
      create={<HackathonBuilderSkeleton title="newTitle" />}
      edit={<HackathonBuilderSkeleton title="editTitle" />}
    />
  )
}

/** The segments, the button and the rows in their final sizes */
async function ListSkeleton() {
  const t = await getTranslations('nav')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="root" title={t('events')} />
      <div className="flex flex-col gap-3 px-page pt-1 max-[359px]:px-page-sm lg:hidden">
        <Skeleton variant="card" cardHeight={44} />
        <Skeleton variant="row" count={4} className="mt-24" />
      </div>
      <div className="hidden px-page-lg pt-3 lg:block">
        <Skeleton variant="card" cardHeight={44} tone="white" className="w-90" />
        <Skeleton variant="card" cardHeight={320} tone="white" className="mt-6" />
      </div>
    </div>
  )
}
