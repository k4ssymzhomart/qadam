'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

/** Not on the paper itself */
export function PrintButton() {
  const t = useTranslations('launch.screen')
  return (
    <Button size="md" className="print:hidden" onClick={() => window.print()} data-testid="poster-print">
      {t('print')}
    </Button>
  )
}
