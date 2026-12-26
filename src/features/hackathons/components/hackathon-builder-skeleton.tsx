import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { Skeleton } from '@/components/ui/skeleton'
import { TEACHER_HACKATHONS } from '../view'

/** The form before it has been read: the title is known, the fields keep their height. */
export async function HackathonBuilderSkeleton({ title }: { title: 'newTitle' | 'editTitle' }) {
  const t = await getTranslations('hackathons.builder')
  return (
    <FocusedPage>
      <AppHeader variant="focused" title={t(title)} close={TEACHER_HACKATHONS} />
      <div className="mx-auto w-full max-w-reading px-page">
        <div className="flex flex-col gap-7 pt-2 lg:pt-6">
          <h1 className="text-title lg:text-title-xl">{t(title)}</h1>
          <Skeleton variant="row" count={2} />
          <Skeleton variant="card" cardHeight={120} />
          <Skeleton variant="row" count={6} />
        </div>
      </div>
    </FocusedPage>
  )
}
