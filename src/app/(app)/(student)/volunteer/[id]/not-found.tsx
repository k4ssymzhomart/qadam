import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'

/** An action this student may not read, or none at all: the page does not say which (P3-S3). */
export default async function InitiativeNotFound() {
  const t = await getTranslations('volunteer')
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col">
      <AppHeader variant="pushed" title={t('detail.title')} hideTitle back="/volunteer" />
      <StatusScreen kind="notFound" action={{ href: '/volunteer', children: t('emptyMineAction') }} />
    </div>
  )
}
