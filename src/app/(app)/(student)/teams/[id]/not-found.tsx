import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'
import { TEAMS_LIST } from '@/features/teams/view'

/** A team of another school or none at all: the page does not say which. */
export default async function TeamNotFound() {
  const [t, tTeams] = await Promise.all([getTranslations('projects'), getTranslations('teams')])
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col">
      <AppHeader variant="pushed" title={t('team')} hideTitle back={TEAMS_LIST} />
      <StatusScreen kind="notFound" action={{ href: TEAMS_LIST, children: tTeams('all') }} />
    </div>
  )
}
