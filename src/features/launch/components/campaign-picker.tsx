import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { ListRow } from '@/components/ui/list-row'
import { StatusPill } from '@/components/ui/status-pill'
import type { Locale } from '@/i18n/locales'
import { almatyToday } from '@/lib/almaty'
import type { Viewer } from '@/lib/auth/viewer'
import { formatShortDateTime, formatTime } from '@/lib/dates'
import type { ScanCampaign } from '../types'

type CampaignPickerProps = {
  campaigns: readonly ScanCampaign[]
  grants: Viewer['liveGrants']
  /** What else this person may do here */
  elsewhere?: ReactNode
}

/** «Выбери акцию»: coupons of several campaigns are taken right now (P6-S12). */
export function CampaignPicker({ campaigns, grants, elsewhere }: CampaignPickerProps) {
  const t = useTranslations('launch')
  const locale = useLocale() as Locale
  const today = almatyToday()
  const when = (time: string) =>
    almatyToday(new Date(time)) === today ? formatTime(time, locale) : formatShortDateTime(time, locale)

  function until({ id, title, endsAt }: ScanCampaign) {
    const grant = grants.find((one) => one.scope === 'campaign' && one.id === id)
    const time = grant?.expiresAt ?? endsAt
    if (!time) return undefined
    return grant ? t('home.coordCard', { title, time: when(time) }) : t('scan.until', { time: when(time) })
  }

  return (
    <div data-testid="scan-picker" className="flex flex-col gap-4">
      <h1 className="text-title">{t('scan.pick')}</h1>
      <ul>
        {campaigns.map((campaign) => (
          <ListRow
            key={campaign.id}
            as="li"
            data-id={campaign.id}
            label={campaign.title}
            sublabel={until(campaign)}
            value={
              campaign.isTest ? (
                <StatusPill kind="campaign_mode" status="test" label={t('result.test')} data-testid="scan-test-pill" />
              ) : undefined
            }
            href={`/scan?c=${campaign.slug}`}
          />
        ))}
      </ul>
      {elsewhere && <div>{elsewhere}</div>}
    </div>
  )
}
