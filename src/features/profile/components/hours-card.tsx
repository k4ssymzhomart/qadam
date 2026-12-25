import { useLocale, useTranslations } from 'next-intl'
import { SummaryCard } from '@/components/ui/summary-card'
import type { Locale } from '@/i18n/locales'
import { formatNumber } from '@/lib/dates'
import type { MyHours } from '../hours-queries'

type HoursCardProps = {
  hours: MyHours
  /** Tells a new student how the first hours get here; /me says it in its list already */
  hint?: boolean
  className?: string
  'data-testid'?: string
}

/** The confirmed hours of this school year [F1.2]; what still waits for the curator is a segment of its own. */
export function HoursCard({ hours, hint = false, ...rest }: HoursCardProps) {
  const t = useTranslations('home')
  const tProfile = useTranslations('profile')
  const locale = useLocale() as Locale
  const { schoolYear, lifetime, pending, actions, certificates } = hours
  return (
    <SummaryCard
      value={formatNumber(schoolYear, locale)}
      unit={t('hours.unit')}
      label={t('hours.label')}
      // There is no goal to fill, so the bar only divides what is there.
      progress={
        pending > 0
          ? {
              value: schoolYear,
              pending,
              max: schoolYear + pending,
              caption: t('hours.pending', { hours: formatNumber(pending, locale) }),
            }
          : undefined
      }
      note={hint && actions + lifetime + pending === 0 ? t('hours.empty') : undefined}
      stats={[
        { label: tProfile('actions'), value: actions },
        { label: tProfile('works'), value: 0 }, // P4
        { label: t('certificates'), value: certificates },
      ]}
      {...rest}
    />
  )
}
