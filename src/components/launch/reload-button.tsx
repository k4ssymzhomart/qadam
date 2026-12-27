'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

/** «Обновить»: an app opened from the home screen has no button of its own for it. On violet, or `onWhite`. */
export function ReloadButton({ onWhite = false }: { onWhite?: boolean }) {
  const t = useTranslations()
  return (
    <Button
      {...(onWhite ? { variant: 'soft', block: true, className: 'md:w-auto' } : { variant: 'ghost', tone: 'onViolet' })}
      onClick={() => window.location.reload()}
      data-testid="coupon-reload"
    >
      {t('launch.coupon.reload')}
    </Button>
  )
}
