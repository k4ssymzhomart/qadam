import { getTranslations } from 'next-intl/server'
import { PublicShell } from '@/components/shell/public-shell'
import { StatusScreen } from '@/components/ui/status-screen'

/** An address that leads to no campaign, or to one that is still a draft (docs/04 §4.2) */
export default async function GoNotFound() {
  const t = await getTranslations('launch.go')
  return (
    <PublicShell>
      <StatusScreen
        kind="notFound"
        title={t('notFoundTitle')}
        body={t('notFoundBody')}
        action={{ href: '/', variant: 'ghost', children: t('home') }}
        data-testid="go-state"
        data-state="not_found"
      />
    </PublicShell>
  )
}
