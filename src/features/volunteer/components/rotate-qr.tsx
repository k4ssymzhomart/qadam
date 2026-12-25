'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { rotateParticipantToken } from '../actions'

/** «Обновить код»: whoever has a photo of the old QR can no longer use it. */
export function RotateQr() {
  const t = useTranslations('volunteer.qr')
  const { value: asking, show, close, sheet } = useSheet<true>()
  const [, act] = useAct()
  return (
    <>
      <Button variant="ghost" tone="onViolet" block onClick={() => show(true)} data-testid="participant-qr-rotate">
        {t('renew')}
      </Button>
      {asking && (
        <ConfirmSheet
          {...sheet}
          art="nametag"
          title={t('renewConfirmTitle')}
          body={t('renewConfirmBody')}
          confirmLabel={t('renew')}
          onConfirm={() => act(rotateParticipantToken, { done: t('renewed'), onOk: close })}
        />
      )}
    </>
  )
}
