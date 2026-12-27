'use client'
import { useTranslations } from 'next-intl'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { useToast } from '@/components/ui/toast'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { resetCampaignTestData, setCampaignMode } from '../../actions'
import type { CampaignAdmin, TestDataReset } from '../../types'
import { useReadAgain } from './live-campaign'

type DangerCardProps = {
  campaign: Pick<CampaignAdmin, 'id' | 'mode'>
  testData: NonNullable<CampaignAdmin['testData']>
}

/** «Опасная зона» (P6-S4), only for the admin: both delete the test data, and each says how much of it first. */
export function DangerCard({ campaign: { id: campaignId, mode }, testData }: DangerCardProps) {
  const t = useTranslations('launch.admin')
  const readAgain = useReadAgain()
  const toast = useToast()
  const { value: asked, show, close, sheet } = useSheet<'reset' | 'live'>()
  const [, act] = useAct()

  const ask = (what: 'reset' | 'live') => {
    show(what)
    readAgain() // for the counts: somebody may have scanned since
  }
  const deleted = ({ coupons, scans }: TestDataReset) => {
    close()
    toast.show({ message: t('testDataDeleted', { coupons, scans }) })
  }
  return (
    <BentoCard span={4} title={t('cardDanger')} data-testid="campaign-danger">
      <Button variant="soft" size="md" className="self-start" onClick={() => ask('reset')} data-testid="campaign-reset">
        {t('resetCta')}
      </Button>
      {mode === 'test' && (
        <div className="border-t border-line pt-4">
          <Button variant="soft" size="md" onClick={() => ask('live')} data-testid="campaign-go-live">
            {t('goLiveCta')}
          </Button>
        </div>
      )}
      {asked === 'reset' && (
        <ConfirmSheet
          {...sheet}
          guarded
          art="trash"
          title={t('resetTitle')}
          body={t('resetBody', testData)}
          confirmLabel={t('resetCta')}
          cancelLabel={t('cancel')}
          onConfirm={() => act(() => resetCampaignTestData({ campaignId }), { onOk: deleted })}
          data-testid="campaign-reset-sheet"
        />
      )}
      {asked === 'live' && (
        <ConfirmSheet
          {...sheet}
          guarded
          art="rocket"
          title={t('goLiveTitle')}
          body={t('goLiveBody', testData)}
          confirmLabel={t('goLiveCta')}
          cancelLabel={t('cancel')}
          onConfirm={() =>
            act(() => setCampaignMode({ campaignId, mode: 'live' }), {
              // Somebody else was first: nothing was deleted now, and the pill has changed
              onOk: (change) => (change.changed ? deleted(change) : close()),
            })
          }
          data-testid="campaign-live-sheet"
        />
      )}
    </BentoCard>
  )
}
