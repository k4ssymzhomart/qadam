import { getTranslations } from 'next-intl/server'
import { StatusScreen } from '@/components/ui/status-screen'
import { brand } from '@/config/brand'

/** The admin has closed this member's access (P2). In the layout, and on every page below it: moving between them does not ask the layout again. */
export async function SeatRevoked() {
  const [t, tCommon] = await Promise.all([getTranslations('committee'), getTranslations('common')])
  return (
    <StatusScreen
      kind="noAccess"
      data-testid="committee-seat-revoked"
      title={t('seatRevokedTitle')}
      body={t('seatRevokedBody', { brand: brand.name })}
      // «/» leads back here, to the home of the role; the showcase is open to everybody
      action={{ href: '/explore', children: tCommon('home') }}
      className="min-h-[calc(100dvh-var(--tabbar-h))] md:min-h-dvh"
    />
  )
}
