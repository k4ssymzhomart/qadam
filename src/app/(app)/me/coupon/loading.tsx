import { getTranslations } from 'next-intl/server'
import { CouponCardLoading } from '@/components/launch/coupon-card'
import { Button } from '@/components/ui/button'
import { telegramBot } from '@/features/telegram/config'

/** With the unseen place of «Получить купон в Telegram» where there is a bot */
export default async function MyCouponLoading() {
  const t = await getTranslations('launch.coupon')
  return (
    <CouponCardLoading
      action={
        telegramBot() && (
          <Button variant="soft" block disabled>
            {t('telegram')}
          </Button>
        )
      }
    />
  )
}
