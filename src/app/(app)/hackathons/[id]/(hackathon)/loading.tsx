import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { HeroBlock } from '@/components/ui/hero-block'
import { Skeleton } from '@/components/ui/skeleton'

/** The violet picture is there at once; its art and the words follow. `/hackathons` sends everybody to their own list. */
export default function HackathonLoading() {
  const t = useTranslations('hackathons')
  return (
    <div className="lg:px-page-lg lg:py-12">
      <div className="md:px-5 md:pt-6 lg:hidden">
        <HeroBlock
          art="trophy"
          size="hero"
          loading
          header={<AppHeader variant="pushed" tone="violet" title={t('page')} hideTitle back="/hackathons" />}
          className="md:mx-auto md:max-w-reading"
        />
      </div>
      <div aria-hidden="true" className="mx-auto hidden h-70 max-w-[69rem] rounded-sheet bg-violet lg:block" />
      <div className="mx-auto flex flex-col gap-6 px-page py-8 md:max-w-reading md:px-0 lg:max-w-[69rem] lg:flex-row-reverse lg:justify-between lg:py-6">
        <div className="flex flex-col gap-4 lg:w-90">
          <Skeleton />
          <Skeleton variant="card" cardHeight={56} />
        </div>
        <Skeleton variant="row" className="w-full max-w-detail" />
      </div>
    </div>
  )
}
