import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/cn'

/** The form before its lists have been read: the title is known, the fields keep their height. */
export async function InitiativeFormSkeleton({ audience }: { audience: 'student' | 'staff' }) {
  const t = await getTranslations('volunteer.form')
  const staff = audience === 'staff'
  return (
    <FocusedPage>
      <AppHeader variant="focused" title={t('newTitle')} close={staff ? '/teacher/initiatives' : '/volunteer'} />
      <div
        className={cn(
          'mx-auto w-full max-w-reading px-page',
          // The columns of the form
          'lg:grid lg:max-w-none lg:grid-cols-[minmax(0,var(--container-reading))_--spacing(90)] lg:justify-center lg:gap-x-12 lg:px-page-lg',
          !staff && 'lg:grid-cols-[minmax(0,var(--container-reading))]',
        )}
      >
        <div className="flex flex-col gap-7 pt-2 lg:pt-6">
          <h1 className="text-title lg:text-title-xl">{t('newTitle')}</h1>
          <Skeleton variant="row" count={1} />
          <Skeleton variant="card" cardHeight={120} />
          <Skeleton variant="row" count={6} />
        </div>
        {staff && <Skeleton variant="card" cardHeight={240} className="hidden pt-6 lg:flex" />}
      </div>
    </FocusedPage>
  )
}
