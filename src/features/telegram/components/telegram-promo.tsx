'use client'
import { useTranslations } from 'next-intl'
import { PromoCard } from '@/components/ui/promo-card'
import { useTelegramLink } from './use-telegram-link'

/** The card on /notifications (docs/02 §7.30). It is gone once Telegram is linked. */
export function TelegramPromo({ role }: { role: string }) {
  const t = useTranslations('settings.telegram')
  const { start, sheet } = useTelegramLink(role)
  return (
    <>
      <PromoCard
        art="phone"
        title={t('promo', { role })}
        action={{ label: t('connect'), onClick: start, testId: 'tg-link-button' }}
        data-testid="telegram-promo"
      />
      {sheet}
    </>
  )
}
