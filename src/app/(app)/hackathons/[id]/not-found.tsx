import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'
import { hackathonsList } from '@/features/hackathons/view'
import { requireViewer } from '@/lib/auth/viewer'

/** A hackathon of another school or none at all: the page does not say which. */
export default async function HackathonNotFound() {
  const [viewer, t, tCommon] = await Promise.all([
    requireViewer(),
    getTranslations('hackathons'),
    getTranslations('common'),
  ])
  const list = hackathonsList(viewer)
  const hasList = viewer.role === 'student' || viewer.isStaff
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh">
      <AppHeader variant="pushed" title={t('page')} hideTitle back={list} />
      <StatusScreen kind="notFound" action={{ href: list, children: hasList ? t('title') : tCommon('home') }} />
    </div>
  )
}
