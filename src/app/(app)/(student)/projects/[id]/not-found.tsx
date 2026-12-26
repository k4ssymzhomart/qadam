import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'

/** Somebody else's draft, a hidden work, another school's or none at all: the page does not say which (P4-S7). */
export default async function WorkNotFound() {
  const [t, tErrors] = await Promise.all([getTranslations('projects'), getTranslations('errors')])
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col">
      <AppHeader variant="pushed" title={t('page')} hideTitle back="/projects" />
      <StatusScreen
        kind="notFound"
        title={tErrors('workUnavailable')}
        action={{ href: '/projects', children: t('browse') }}
      />
    </div>
  )
}
