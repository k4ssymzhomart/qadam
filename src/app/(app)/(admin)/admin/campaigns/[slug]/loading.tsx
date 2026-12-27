import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { BentoGrid } from '@/components/shell/bento-grid'
import { Skeleton } from '@/components/ui/skeleton'

/** The title, the switches and the numbers in their final places; the other cards follow below them. */
export default function CampaignLoading() {
  const t = useTranslations('launch.admin')
  return (
    <div className="lg:min-h-dvh lg:bg-mist">
      <AppHeader variant="pushed" onMist title={t('listTitle')} hideTitle back="/admin/campaigns" />
      {/* the large title of `AppHeader` */}
      <div className="px-page pb-2 pt-2 md:pt-8 lg:px-page-lg lg:pt-10">
        <Skeleton variant="card" cardHeight={36} className="w-3/5 lg:hidden" />
        <Skeleton variant="card" tone="white" cardHeight={52} className="hidden w-2/5 lg:flex" />
      </div>
      <BentoGrid className="lg:pt-6">
        <Skeleton variant="card" tone="white" cardHeight={560} className="md:col-span-2 lg:col-span-4" />
        <Skeleton variant="card" tone="white" cardHeight={560} className="md:col-span-2 lg:col-span-8" />
      </BentoGrid>
    </div>
  )
}
