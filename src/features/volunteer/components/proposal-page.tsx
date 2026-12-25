import { useLocale, useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { TextLink } from '@/components/ui/text-link'
import type { Locale } from '@/i18n/locales'
import { formatNumber } from '@/lib/dates'
import type { ProposalReview } from '../queries'
import { ProposalActions } from './proposal-sheets'

const LIST = '/teacher/initiatives?seg=pending'

/**
 * A student's proposal as the teacher reads it before answering for it (US-VOL-08): everything that will be published,
 * then «Одобрить» or «Вернуть с комментарием». After a return the same address says where the action is now.
 */
export function ProposalPage({ proposal }: { proposal: ProposalReview }) {
  const t = useTranslations('volunteer')
  const tTeacher = useTranslations('teacher.initiatives')
  const locale = useLocale() as Locale
  const { id, title, status, passed } = proposal
  const waiting = status === 'pending_approval'
  return (
    <div data-testid="proposal-page" data-id={id}>
      <AppHeader
        variant="pushed"
        title={title}
        back={LIST}
        actions={
          // Once the day has passed a new date is what the page is for, and the bar has this link
          waiting &&
          !passed && (
            <Button variant="ghost" size="sm" href={`/teacher/initiatives/${id}?mode=edit`} data-testid="proposal-edit">
              {tTeacher('edit')}
            </Button>
          )
        }
      />
      <div className="flex max-w-reading flex-col gap-5 px-page pb-6 max-[359px]:px-page-sm lg:box-content lg:px-page-lg">
        <div className="flex flex-col items-start gap-3">
          <p className="text-body text-muted">{`${proposal.dateLabel} · ${proposal.timeLabel}`}</p>
          <div className="flex flex-wrap gap-1.5">
            <StatusPill kind="initiative_status" status={status} label={t(`initiativeStatus.${status}`)} />
            <Tag tone="quiet" label={t(`format.${proposal.format}`)} />
            <Tag label={t('hours', { n: formatNumber(proposal.durationHours, locale) })} />
          </div>
        </div>
        {waiting ? (
          <>
            {passed && <Notice tone="warning">{tTeacher('startPassed')}</Notice>}
            {proposal.description && (
              <p className="text-body wrap-anywhere whitespace-pre-line" data-testid="proposal-description">
                {proposal.description}
              </p>
            )}
            <Facts proposal={proposal} />
            <ProposalActions proposal={proposal} page />
          </>
        ) : (
          <>
            <Notice data-testid="proposal-with-student">{tTeacher('withStudent')}</Notice>
            <Button href={LIST} className="self-start" size="md" data-testid="proposal-to-list">
              {tTeacher('toProposals')}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

function Facts({ proposal }: { proposal: ProposalReview }) {
  const t = useTranslations('volunteer')
  const tForm = useTranslations('volunteer.form')
  const tStaff = useTranslations('teacher.initiatives.form')
  const tCategory = useTranslations('categories')
  const { format, offCampus, location, onlineUrl, capacity, gradeMin, gradeMax, visibility, partners } = proposal
  const places = capacity === null ? tForm('noLimit') : String(capacity)
  // An open end reads as the first or the last grade, as on the page of the action
  const [from, to] = [gradeMin ?? 1, gradeMax ?? 12]
  const grades = from === to ? t('gradeLimitOne', { grade: from }) : t('gradeLimit', { from, to })
  const facts = [
    [tForm('category'), tCategory(proposal.category)],
    format !== 'online' && [tForm('place'), tForm(offCampus ? 'placeOff' : 'placeSchool')],
    location && [tForm('location'), location],
    onlineUrl && [
      tForm('onlineUrl'),
      // The address itself: whoever approves it has to see where it leads
      <TextLink key="link" href={onlineUrl} external className="text-left">
        <span className="min-w-0 wrap-anywhere">{onlineUrl}</span>
      </TextLink>,
    ],
    [tForm('capacity'), capacity !== null && proposal.waitlistEnabled ? `${places} · ${tForm('waitlist')}` : places],
    [tForm('grades'), gradeMin === null && gradeMax === null ? tForm('gradeAny') : grades],
    [tStaff('visibility'), tStaff(visibility === 'public' ? 'visibilityPublic' : 'visibilitySchool')],
    partners.length > 0 && [tStaff('partner'), partners.join(', ')],
    proposal.proposedByStudent && [t('feed.organiser'), t('proposedByStudent')],
  ] as const
  return (
    <ul data-testid="proposal-facts">
      {facts.map(
        (fact) => fact && <ListRow key={String(fact[0])} as="li" variant="summary" label={fact[0]} value={fact[1]} />,
      )}
    </ul>
  )
}
