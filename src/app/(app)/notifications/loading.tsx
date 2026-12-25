import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { Skeleton } from '@/components/ui/skeleton'

export default function NotificationsLoading() {
  const t = useTranslations('notifications')
  return (
    <div className="mx-auto max-w-reading">
      <AppHeader variant="pushed" title={t('page.title')} />
      <div className="flex flex-col gap-10 px-page lg:px-page-lg pt-2">
        <div aria-hidden="true" className="h-11 rounded-sheet bg-mist" />
        <Skeleton variant="row" count={6} />
      </div>
    </div>
  )
}
