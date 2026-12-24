import { getTranslations } from 'next-intl/server'
import { NoAccessScreen, ViewerShell } from '@/components/shell/no-access-screen'
import { StatusScreen } from '@/components/ui/status-screen'
import { brand } from '@/config/brand'
import { hasRole, requireOnboarded } from '@/lib/auth/viewer'

export default async function CommitteeLayout({ children }: LayoutProps<'/committee'>) {
  const viewer = await requireOnboarded({ roleHint: 'committee' })
  if (!hasRole(viewer, 'committee')) return <NoAccessScreen viewer={viewer} reason="wrongRole" />
  if (viewer.isCommittee) return <ViewerShell viewer={viewer}>{children}</ViewerShell>
  const [t, tCommon] = await Promise.all([getTranslations('committee'), getTranslations('common')])
  return (
    <ViewerShell viewer={viewer}>
      <StatusScreen
        kind="noAccess"
        data-testid="committee-seat-revoked"
        title={t('seatRevokedTitle')}
        body={t('seatRevokedBody', { brand: brand.name })}
        // «/» leads back here, to the home of the role; the showcase is open to everybody
        action={{ href: '/explore', children: tCommon('home') }}
        className="min-h-[calc(100dvh-var(--tabbar-h))] md:min-h-dvh"
      />
    </ViewerShell>
  )
}
