import { useTranslations } from 'next-intl'
import { PublicShell } from '@/components/shell/public-shell'
import { StatusScreen } from '@/components/ui/status-screen'

// Root 404 (P1 §6.6): keeps noindex from the root layout.
export default function NotFound() {
  const t = useTranslations('common')
  return (
    <PublicShell>
      <StatusScreen kind="notFound" action={{ href: '/', children: t('home') }} />
    </PublicShell>
  )
}
