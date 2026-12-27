import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

/** The title at once, then the card of the campaigns in its final place. */
export default function CampaignsLoading() {
  const t = useTranslations('launch.admin')
  return (
    <div className="min-h-[calc(100dvh-var(--tabbar-h))] bg-mist md:min-h-dvh">
      <div className="bg-white lg:bg-transparent">
        <AppHeader variant="root" title={t('listTitle')} />
      </div>
      <div className="flex flex-col gap-6 px-page py-6 max-[359px]:px-page-sm lg:max-w-app lg:px-page-lg">
        <Skeleton variant="card" tone="white" cardHeight={180} />
      </div>
    </div>
  )
}
