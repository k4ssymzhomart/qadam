import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'

/** No such action for this school, or none at all: the page does not say which. */
export default function InitiativeNotFound() {
  const t = useTranslations('attendance')
  const tNav = useTranslations('nav')
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh">
      <AppHeader variant="pushed" title={t('mark')} hideTitle back="/teacher/initiatives" />
      <StatusScreen kind="notFound" action={{ href: '/teacher/initiatives', children: tNav('events') }} />
    </div>
  )
}
