import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatTile } from '@/components/ui/stat-tile'
import type { Locale } from '@/i18n/locales'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/dates'
import type { SchoolStats } from '../types'
import { STAT_GRID } from './stat-grid'

/**
 * «Статистика» of the school hub (P5-S15) [F5.3]: what `stats()` has counted, nothing about one person. The queues lead
 * to the screens where they get shorter. There is no download (Stage 2).
 */
export function StatsView({ stats: { totals, active, queues } }: { stats: SchoolStats }) {
  const t = useTranslations('stats')
  const locale = useLocale() as Locale
  const number = (value: number) => formatNumber(value, locale)
  const tile = (name: string, value: number, label: string, href?: string) => (
    <StatTile
      key={name}
      value={number(value)}
      label={label}
      {...(href !== undefined && { href })}
      data-testid={`stat-tile-${name}`}
    />
  )
  const group = (title: ReactNode, className: string, grid: string, tiles: ReactNode) => (
    <SettingsSection card title={title} className={cn('@container', className)}>
      <div className={cn(STAT_GRID, grid)}>{tiles}</div>
    </SettingsSection>
  )

  return (
    <div className="lg:grid lg:grid-cols-12 lg:gap-6" data-testid="school-stats">
      {group(
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Art name="chart-card" size={40} />
          {/* basis: with very large text the words go under the picture */}
          <span className="min-w-0 flex-[1_1_10rem] wrap-break-word">{t('toDate')}</span>
        </span>,
        'lg:col-span-8',
        'md:grid-cols-3',
        <>
          {tile('students', totals.students, t('students'))}
          {tile('teachers', totals.teachers, t('teachers'))}
          {tile('participants', totals.participants, t('participants'))}
          {tile('volunteer_hours', totals.volunteer_hours, t('volunteerHours'))}
          {tile('initiatives', totals.initiatives, t('initiatives'))}
          {tile('projects', totals.projects, t('projects'))}
          {tile('research', totals.research, t('research'))}
          {tile('certificates', totals.certificates, t('certificates'))}
          {tile('hackathons', totals.hackathons, t('hackathons'))}
        </>,
      )}
      {group(
        t('activity'),
        'lg:col-span-4',
        'md:grid-cols-3 lg:grid-cols-1',
        <>
          {tile('dau', active.dau, t('dau'))}
          {tile('wau', active.wau, t('wau'))}
          {tile('mau', active.mau, t('mau'))}
        </>,
      )}
      {group(
        t('queues'),
        'lg:col-span-12',
        '',
        <>
          {tile('pending_reviews', queues.works, t('pendingReviews'), '/teacher/reviews')}
          {tile('pending_teachers', queues.teachers, t('pendingTeachers'), '/teacher/school?view=teachers')}
          {tile('unverified_students', queues.students, t('unverifiedStudents'), '/teacher/school?view=students')}
          {tile('pending_proposals', queues.proposals, t('pendingProposals'), '/teacher/initiatives?seg=pending')}
          {tile('open_reports', queues.reports, t('openReports'), '/teacher/school?view=reports')}
        </>,
      )}
    </div>
  )
}
