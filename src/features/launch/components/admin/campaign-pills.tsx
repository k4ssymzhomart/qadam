import { useTranslations } from 'next-intl'
import { StatusPill } from '@/components/ui/status-pill'
import type { CampaignListItem } from '../../types'

const STATUS = { draft: 'statusDraft', live: 'statusLive', closed: 'statusClosed' } as const
const MODE = { test: 'modeTest', live: 'modeLive' } as const

type CampaignPillsProps = Pick<CampaignListItem, 'status' | 'mode'> & { size?: 'sm' | 'md'; onViolet?: boolean }

/** «Запущена» · «Тестовый режим» (docs/02 §8.6). For server and client components. */
export function CampaignPills({ status, mode, ...look }: CampaignPillsProps) {
  const t = useTranslations('launch.admin')
  return (
    <span className="flex flex-wrap gap-1.5">
      <StatusPill kind="campaign_status" status={status} label={t(STATUS[status])} {...look} />
      <StatusPill kind="campaign_mode" status={mode} label={t(MODE[mode])} {...look} />
    </span>
  )
}

/** What students meet at this moment; `null` for a draft and a stopped campaign, whose pill says it all. */
export function useStateWord() {
  const t = useTranslations()
  return (state: CampaignListItem['state']): string | null => {
    switch (state) {
      case 'open':
        return t('launch.admin.stateOpen')
      case 'not_started':
        return t('launch.admin.stateNotStarted')
      case 'paused':
        return t('launch.screen.paused')
      case 'out_of_stock':
        return t('launch.go.outOfStockTitle')
      case 'issuing_ended':
        return t('launch.go.endedTitle')
      case 'stopped':
      case 'not_found':
        return null
    }
  }
}
