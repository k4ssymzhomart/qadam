import 'server-only'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { getScanCampaigns } from '../queries'
import { formatUntil } from '../until'

/** Under «Сканер» on /me: «Ты координатор акции «…» до 17:30», a line for each launch (P6-S12). */
export async function coordinatorLines(viewer: Viewer, locale: Locale): Promise<ReactNode> {
  const [t, campaigns] = await Promise.all([getTranslations('launch.home'), getScanCampaigns(viewer, locale)])
  const lines = campaigns.flatMap(({ id, title, endsAt }) => {
    const until = viewer.liveGrants.find((grant) => grant.scope === 'campaign' && grant.id === id)?.expiresAt ?? endsAt
    if (!until) return []
    return (
      <span key={id} className="block">
        {t('coordCard', { title, time: formatUntil(until, locale) })}
      </span>
    )
  })
  return lines.length > 0 ? lines : undefined
}
