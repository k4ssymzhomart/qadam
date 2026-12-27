import { useLocale, useTranslations } from 'next-intl'
import { StatTile } from '@/components/ui/stat-tile'
import { Tag } from '@/components/ui/tag'
import type { Locale } from '@/i18n/locales'
import { formatNumber } from '@/lib/dates'
import type { AdminSchoolStats } from '../types'
import { STAT_GRID } from './stat-grid'

/**
 * «Статистика» on /admin (P5-S15) [F5.3]: every active school, what it has done and what waits there. The queues are no
 * links: they belong to the staff of the school.
 */
export function AdminStats({ schools }: { schools: AdminSchoolStats[] }) {
  return (
    <ul className="flex flex-col gap-8">
      {schools.map((school) => (
        <SchoolNumbers key={school.id} school={school} />
      ))}
    </ul>
  )
}

function SchoolNumbers({ school: { id, name, stats } }: { school: AdminSchoolStats }) {
  const t = useTranslations('stats')
  const locale = useLocale() as Locale
  const { totals, queues } = stats
  const number = (value: number) => formatNumber(value, locale)
  return (
    <li className="@container flex flex-col gap-4" data-testid="admin-stats-school" data-id={id}>
      <h3 className="text-body-strong wrap-anywhere">{name}</h3>
      <div className={STAT_GRID}>
        <StatTile value={number(totals.participants)} label={t('participants')} data-testid="stat-tile-participants" />
        <StatTile
          value={number(totals.volunteer_hours)}
          label={t('volunteerHours')}
          data-testid="stat-tile-volunteer_hours"
        />
        <StatTile value={number(totals.projects + totals.research)} label={t('works')} data-testid="stat-tile-works" />
        <StatTile value={number(totals.certificates)} label={t('certificates')} data-testid="stat-tile-certificates" />
      </div>
      <div>
        <h4 className="mb-2 text-small text-muted">{t('queues')}</h4>
        <ul className="flex flex-wrap gap-1.5" data-testid="admin-stats-queues">
          {(
            [
              ['works', t('pendingReviews')],
              ['teachers', t('pendingTeachers')],
              ['students', t('unverifiedStudents')],
              ['proposals', t('pendingProposals')],
              ['reports', t('openReports')],
            ] as const
          ).map(([queue, label]) => (
            <li key={queue} className="max-w-full">
              <Tag tone="quiet" label={`${label} · ${number(queues[queue])}`} />
            </li>
          ))}
        </ul>
      </div>
    </li>
  )
}
