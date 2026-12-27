import { getTranslations } from 'next-intl/server'
import type { Viewer } from '@/lib/auth/viewer'
import { getTelegramOffer } from '../queries'
import { SendCouponButton } from './send-coupon-button'
import { TelegramLinkButton } from './telegram-link-button'

/** «Получить купон в Telegram» under a good coupon (P7-S9). Whoever links Telegram here gets it right after «Start». */
export async function CouponTelegram({ viewer, slug }: { viewer: Viewer; slug: string }) {
  const [offer, t] = await Promise.all([getTelegramOffer(viewer), getTranslations('launch.coupon')])
  if (!offer) return null
  const label = t('telegram')
  return (
    // The card around it is read out when it changes; the sheet that opens from here speaks for itself.
    <div aria-live="off" className="w-full">
      {offer.linked ? (
        <SendCouponButton slug={slug} label={label} />
      ) : (
        <TelegramLinkButton role={viewer.role} variant="soft" label={label} />
      )}
    </div>
  )
}
