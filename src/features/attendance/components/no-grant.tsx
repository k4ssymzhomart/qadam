import { useTranslations } from 'next-intl'
import { StatusScreen } from '@/components/ui/status-screen'

/** /scan for somebody without a live grant: said before any camera starts (P3-S15). */
export function NoGrant() {
  const t = useTranslations('scan')
  const tCommon = useTranslations('common')
  return (
    <StatusScreen
      kind="noAccess"
      title={t('coordOnly')}
      reason={t('coordOnlyBody')}
      action={{ href: '/home', children: tCommon('home') }}
      data-testid="scan-no-grant"
    />
  )
}
