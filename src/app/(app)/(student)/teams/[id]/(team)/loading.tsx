import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { HeroBlock } from '@/components/ui/hero-block'
import { Skeleton } from '@/components/ui/skeleton'
import { TEAMS_LIST } from '@/features/teams/view'

/** The violet picture is there at once; its art and the words follow. */
export default function TeamLoading() {
  const t = useTranslations('projects')
  return (
    <div className="lg:px-page-lg lg:py-12">
      <div className="md:px-5 md:pt-6 lg:hidden">
        <HeroBlock
          art="blocks"
          size="hero"
          loading
          header={<AppHeader variant="pushed" tone="violet" title={t('team')} hideTitle back={TEAMS_LIST} />}
          className="md:mx-auto md:max-w-reading"
        />
      </div>
      <div aria-hidden="true" className="mx-auto hidden h-70 max-w-[69rem] rounded-sheet bg-violet lg:block" />
      <div className="mx-auto flex flex-col gap-6 px-page py-8 md:max-w-reading md:px-0 lg:max-w-[69rem] lg:flex-row-reverse lg:justify-between lg:py-6">
        <div className="flex flex-col gap-4 lg:w-90">
          {/* Its kind and its name (on a wide screen on the violet card), the faces, the button */}
          <Skeleton className="min-h-15.5 lg:hidden" />
          <Skeleton variant="card" cardHeight={32} className="w-2/5" />
          <Skeleton variant="card" cardHeight={56} />
        </div>
        <Skeleton variant="row" className="w-full max-w-detail" />
      </div>
    </div>
  )
}
