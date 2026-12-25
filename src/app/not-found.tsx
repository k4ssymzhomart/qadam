import { getTranslations } from 'next-intl/server'
import { PublicShell } from '@/components/shell/public-shell'
import { StatusScreen } from '@/components/ui/status-screen'

// Root 404 (P1 §6.6): keeps noindex from the root layout.
export default async function NotFound() {
  const t = await getTranslations('common')
  return (
    <PublicShell>
      <StatusScreen kind="notFound" action={{ href: '/', children: t('home') }} />
    </PublicShell>
  )
}
