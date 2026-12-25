import { useTranslations } from 'next-intl'
import { EmptyState } from '@/components/ui/empty-state'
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

/** A coordinator on a day without an action to mark. */
export function NothingToday() {
  const t = useTranslations('scan')
  const tCommon = useTranslations('common')
  return (
    <EmptyState
      size="screen"
      headingLevel="h1"
      art="plan"
      title={t('nothingToday')}
      action={{ href: '/home', children: tCommon('home') }}
      className="px-page max-[359px]:px-page-sm md:px-0"
      data-testid="scan-nothing-today"
    />
  )
}
