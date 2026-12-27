'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { QRCard } from '@/components/qr/qr-card'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { useAct } from '@/lib/use-act'
import { issueProbeCoupon } from '../../actions'
import type { CampaignAdmin, ProbeCoupon } from '../../types'
import { useLive } from './live-campaign'

type ProbeCardProps = {
  campaign: Pick<CampaignAdmin, 'id' | 'status'>
  /** The test data has just been deleted, this coupon with it */
  gone: boolean
}

/** «Проверка перед стартом» (P6-S4): a coupon for the scanners only. Its token stays inside the picture. */
export function ProbeCard({ campaign, gone }: ProbeCardProps) {
  const t = useTranslations('launch.admin')
  const tCoupon = useTranslations()
  const { stats } = useLive()
  const [probe, setProbe] = useState<ProbeCoupon | null>(null)
  const [pending, act] = useAct()
  const running = (stats?.status ?? campaign.status) === 'live'
  const shown = running && !gone ? probe : null
  return (
    <BentoCard span={4} title={t('cardProbe')} data-testid="campaign-probe">
      <div aria-live="polite" className="flex flex-col gap-3">
        {shown && (
          <QRCard
            svg={shown.svg}
            alt={tCoupon('launch.coupon.testRibbon')}
            code={shown.shortCode}
            className="self-center p-0"
            data-testid="campaign-probe-qr"
          />
        )}
        <p className="text-body text-muted">{running ? t('probeBody') : t('probeDraft')}</p>
      </div>
      <div className="flex flex-col items-start gap-2">
        <Button
          variant="soft"
          size="md"
          loading={pending}
          disabled={!running}
          onClick={() => void act(() => issueProbeCoupon({ campaignId: campaign.id }), { onOk: setProbe })}
          data-testid="campaign-probe-create"
        >
          {t('probe')}
        </Button>
        {shown && <p className="text-small text-muted">{t('probeNote')}</p>}
      </div>
    </BentoCard>
  )
}
