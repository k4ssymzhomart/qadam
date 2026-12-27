import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'

/** No campaign with this address, or a draft of another school: the page does not say which. */
export default function CampaignNotFound() {
  const t = useTranslations('launch.admin')
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh">
      <AppHeader variant="pushed" title={t('listTitle')} hideTitle back="/admin/campaigns" />
      <StatusScreen kind="notFound" action={{ href: '/admin/campaigns', children: t('listTitle') }} />
    </div>
  )
}
