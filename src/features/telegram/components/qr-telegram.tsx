import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { TelegramOffer } from '../types'
import { TelegramLinkButton } from './telegram-link-button'

/** «Открыть в Telegram» under the participant's QR (docs/02 §7.8): the bot answers /qr with the same code. */
export function QrTelegram({ offer, role }: { offer: TelegramOffer; role: string }) {
  const t = useTranslations('volunteer.qr')
  const tUi = useTranslations('ui')
  if (!offer) return null
  if (!offer.linked)
    return <TelegramLinkButton role={role} variant="white" label={t('openTelegram')} data-testid="me-qr-telegram" />
  return (
    <div className="flex flex-col gap-2">
      <Button
        href={`https://t.me/${offer.bot}`}
        target="_blank"
        rel="noopener noreferrer"
        variant="white"
        block
        data-testid="me-qr-telegram"
      >
        {t('openTelegram')}
        <VisuallyHidden> {tUi('newTab')}</VisuallyHidden>
      </Button>
      <p className="text-small">{t('telegramHint')}</p>
    </div>
  )
}
