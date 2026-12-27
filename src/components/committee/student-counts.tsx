import { useLocale, useTranslations } from 'next-intl'
import type { StudentCardItem } from '@/features/committee/types'
import { cn } from '@/lib/cn'
import { hoursText } from '@/lib/hours'

type StudentCountsProps = {
  /** Confirmed numbers only; what is left out is not known here and does not show */
  counts: StudentCardItem['counts']
  /** On the violet card that the head of a portfolio becomes from 1200 px */
  hero?: boolean
  className?: string
}

/** Проекты · Ресерчи · Часы · Грамоты, the number over its name (docs/02 §5.7.5). */
export function StudentCounts({ counts, hero = false, className }: StudentCountsProps) {
  const t = useTranslations('committee')
  const locale = useLocale()
  const rows = [
    { key: 'projects', label: t('sections.projects'), value: counts.projects },
    { key: 'research', label: t('sections.research'), value: counts.research },
    { key: 'hours', label: t('filter.hours'), value: hoursText(counts.hours, locale) },
    { key: 'certificates', label: t('sections.certificates'), value: counts.certificates },
  ].filter((row) => row.value !== undefined)

  return (
    <dl className={cn('flex flex-wrap gap-x-4 gap-y-2', hero && 'lg:gap-x-8', className)}>
      {rows.map(({ key, label, value }) => (
        // The name comes first in the DOM, so the two read as a pair
        <div key={key} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className={cn('text-small text-muted', hero && 'lg:text-label lg:text-white')}>{label}</dt>
          <dd className={cn('text-body-strong tabular-nums', hero && 'lg:text-title')}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
