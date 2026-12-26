import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'
import { TEACHER_HACKATHONS } from '@/features/hackathons/view'

/** `?edit=` with a hackathon of another school, or with none at all: the page does not say which. */
export default function HackathonFormNotFound() {
  const t = useTranslations('hackathons')
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh">
      <AppHeader variant="pushed" title={t('page')} hideTitle back={TEACHER_HACKATHONS} />
      <StatusScreen kind="notFound" action={{ href: TEACHER_HACKATHONS, children: t('title') }} />
    </div>
  )
}
