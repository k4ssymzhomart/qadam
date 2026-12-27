import { useTranslations } from 'next-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { Glyph } from '@/components/ui/glyph'
import { SettingsSection } from '@/components/ui/settings-section'
import { Tag } from '@/components/ui/tag'
import { TextLink } from '@/components/ui/text-link'
import { cn } from '@/lib/cn'
import type { ReportGroup } from '../types'
import { ReportDecision } from './report-decision'

/**
 * «Жалобы» of the school hub (P5-S8, docs/01 §7.9) [N9]: what was reported and why, the longest wait first. The number
 * in the title counts things, as in the inbox. Who has reported them is told nowhere.
 */
export function ReportsView({ groups }: { groups: ReportGroup[] }) {
  const t = useTranslations('teacher.school')
  return (
    <SettingsSection
      card
      title={groups.length > 0 ? `${t('reports')} · ${groups.length}` : t('reports')}
      footnote={groups.length > 0 ? t('reportsNote') : undefined}
      data-testid="school-reports"
    >
      {groups.length === 0 ? (
        <EmptyState
          size="section"
          art="clipboard"
          title={t('queueEmpty')}
          body={t('reportsEmptyBody')}
          headingLevel="h3"
          data-testid="school-reports-empty"
        />
      ) : (
        <ul>
          {groups.map((group) => (
            <ReportItem key={`${group.target.type}:${group.target.id}`} group={group} />
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}

/** One reported thing. Only a work can be hidden here; everything else is changed on its own page first. */
function ReportItem({ group: { target, title, reasons, latest, date, seen, hold, href } }: { group: ReportGroup }) {
  const t = useTranslations('teacher.school')
  const tReason = useTranslations('common.report.reason')
  const hiddenBySchool = useTranslations('teacher.review.hidden')('moderation')
  const name = title ?? t('itemGone')
  const isWork = target.type === 'work'
  // The author of a hidden work has had the reason of the school already, and gets no second one
  const canHide = isWork && title !== null && hold !== 'moderation'
  return (
    <li
      data-testid="school-report-row"
      data-target={target.id}
      data-type={target.type}
      className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line py-5 first:pt-2 last:border-b-0 last:pb-0"
    >
      <div className="flex min-w-0 flex-[1_1_18rem] flex-col items-start gap-2 md:max-w-reading">
        <Tag label={t(`target.${target.type}`)} />
        <h3 className="max-w-full text-body-strong wrap-anywhere">{name}</h3>
        <ul className="flex flex-wrap gap-1.5">
          {reasons.map(({ reason, count }) => (
            <li key={reason} className="max-w-full">
              <Tag tone="quiet" label={`${tReason(reason)} · ${count}`} />
            </li>
          ))}
        </ul>
        {latest && <p className="max-w-full text-label wrap-anywhere">{t('latestReport', { text: latest })}</p>}
        <p className="text-small text-muted">{t('lastReport', { date })}</p>
        {hold && (
          <p className="flex items-start gap-1.5 text-small text-warning-ink" data-testid="school-report-hold">
            <Glyph name="eye-off" size={16} className="mt-px shrink-0" />
            <span className="min-w-0">
              {hold === 'moderation' ? hiddenBySchool : hold === 'school' ? t('hiddenByReports') : t('held')}
            </span>
          </p>
        )}
        {href && !isWork && <p className="text-small text-muted">{t('actOnPage')}</p>}
      </div>
      {/* Under the text, the word of a ghost button stands in line with it */}
      <div className={cn('flex max-w-full flex-wrap items-center gap-x-2 gap-y-1', !canHide && 'max-md:-ml-4')}>
        <ReportDecision target={target} title={title} canHide={canHide} seen={seen} />
        {href && (
          <TextLink
            href={href}
            aria-label={t('openNamed', { title: name })}
            className="px-2"
            data-testid="school-report-open"
          >
            {t('open')}
            <Glyph name="chevron-right" size={16} />
          </TextLink>
        )}
      </div>
    </li>
  )
}
