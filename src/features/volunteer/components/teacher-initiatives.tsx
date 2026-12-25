import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { categories, type Category } from '@/config/categories'
import { InitiativePill } from '@/components/volunteer/initiative-pill'
import type { Locale } from '@/i18n/locales'
import { formatNumber } from '@/lib/dates'
import type { PendingProposal, TeacherInitiative, TeacherInitiatives } from '../queries'
import { MorePast } from './more-past'
import { ProposalActions } from './proposal-sheets'

export const NEW_INITIATIVE = '/teacher/initiatives/new'
const categoryArt = (category: Category) => categories.find((c) => c.key === category)!.art

/** «События» of the school's staff (docs/02 §7.34): their actions, the proposals of the students, what is over. */
export function TeacherInitiativesLists({ mine, pending, past, pastTotal }: TeacherInitiatives) {
  const t = useTranslations('teacher.initiatives')
  return (
    <div className="lg:flex lg:flex-col lg:gap-6">
      <SettingsSection card title={t('sections.mine')} className="mt-6" data-testid="teacher-initiatives-mine">
        {mine.length === 0 ? (
          <EmptyState size="section" headingLevel="h3" art="megaphone" title={t('empty')} body={t('emptyBody')} />
        ) : (
          <ul>
            {mine.map((item) => (
              <MineRow key={item.id} {...item} />
            ))}
          </ul>
        )}
      </SettingsSection>
      <SettingsSection
        card
        id="pending"
        title={pending.length > 0 ? `${t('sections.pending')} · ${pending.length}` : t('sections.pending')}
        className="scroll-mt-18 md:scroll-mt-6"
        data-testid="teacher-initiatives-pending"
      >
        {pending.length === 0 ? (
          <p className="text-label text-muted">{t('pendingEmpty')}</p>
        ) : (
          <ul>
            {pending.map((item) => (
              <ProposalRow key={item.id} {...item} />
            ))}
          </ul>
        )}
      </SettingsSection>
      {past.length > 0 && (
        <SettingsSection card title={t('sections.past')} data-testid="teacher-initiatives-past">
          <ul>
            {past.map((item) => (
              <PastRow key={item.id} {...item} />
            ))}
          </ul>
          <MorePast shown={past.length} total={pastTotal} />
        </SettingsSection>
      )}
    </div>
  )
}

/** «28 / 30» to the eye, «28 из 30 мест» to the ear; without a limit only how many have signed up. */
function Places({ registered, capacity }: Pick<TeacherInitiative, 'registered' | 'capacity'>) {
  const t = useTranslations('teacher.initiatives')
  const tFeed = useTranslations('volunteer.feed')
  if (capacity === null) return t('signedUp', { n: registered })
  return (
    <>
      <span aria-hidden="true" className="tabular-nums">{`${registered} / ${capacity}`}</span>
      <VisuallyHidden>{tFeed('placesTaken', { taken: registered, capacity })}</VisuallyHidden>
    </>
  )
}

function MineRow({
  id,
  href,
  title,
  category,
  status,
  dateLabel,
  registered,
  capacity,
  ended,
  signupClosed,
  toConfirm,
}: TeacherInitiative) {
  const t = useTranslations('teacher.initiatives')
  return (
    <ListRow
      as="li"
      data-id={id}
      data-testid="teacher-initiative"
      href={href}
      leading={<Art name={categoryArt(category)} size={28} />}
      label={title}
      sublabel={
        <>
          <span className="block">{dateLabel}</span>
          <span className="flex flex-wrap gap-1.5 pt-1.5">
            <InitiativePill status={status} ended={ended} signupClosed={signupClosed} />
            {toConfirm > 0 && <Tag label={t('confirmList')} data-testid="teacher-initiative-to-confirm" />}
          </span>
        </>
      }
      value={status === 'draft' ? undefined : <Places registered={registered} capacity={capacity} />}
    />
  )
}

type RowProps = {
  item: Pick<TeacherInitiative, 'id' | 'href' | 'title' | 'category'>
  meta: ReactNode
  tags?: ReactNode
  actions: ReactNode
  testId: string
}
/** Like `PersonRow`: a row with its own buttons, under the words on phones and on the right from 768 px. */
function ActionRow({ item, meta, tags, actions, testId }: RowProps) {
  return (
    <li
      data-id={item.id}
      data-testid={testId}
      className="flex flex-wrap items-start gap-x-3.5 gap-y-3 border-b border-line py-3.5 last:border-b-0"
    >
      <Art name={categoryArt(item.category)} size={28} />
      <div className="flex min-w-0 flex-[1_1_12rem] flex-col items-start gap-1 wrap-anywhere">
        {/* `relative` with the enlarged target: the title alone would be 24 px tall */}
        <Link
          id={`initiative-${item.id}`}
          href={item.href}
          className="relative text-body underline-offset-4 before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] hover:underline"
        >
          {item.title}
        </Link>
        {meta}
        {tags && <div className="flex flex-wrap gap-1.5 pt-0.5">{tags}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:w-full">{actions}</div>
    </li>
  )
}

function ProposalRow(item: PendingProposal) {
  const t = useTranslations('volunteer')
  const tTeacher = useTranslations('teacher.initiatives')
  const locale = useLocale() as Locale
  const { dateLabel, location, format, durationHours } = item
  return (
    <ActionRow
      item={item}
      testId="teacher-proposal"
      meta={
        <>
          <p className="text-small text-muted">{dateLabel}</p>
          {location && <p className="text-small text-muted">{location}</p>}
          {item.passed && <p className="text-small text-warning-ink">{tTeacher('startPassed')}</p>}
        </>
      }
      tags={
        <>
          <Tag tone="quiet" label={t(`format.${format}`)} />
          <Tag label={t('hours', { n: formatNumber(durationHours, locale) })} />
        </>
      }
      actions={<ProposalActions proposal={item} describedBy={`initiative-${item.id}`} />}
    />
  )
}

function PastRow(item: TeacherInitiative) {
  const t = useTranslations('teacher.initiatives')
  const tStatus = useTranslations('volunteer.initiativeStatus')
  return (
    <ActionRow
      item={item}
      testId="teacher-initiative-past"
      meta={<p className="text-small text-muted">{item.dateLabel}</p>}
      tags={
        item.status === 'cancelled' && (
          <StatusPill kind="initiative_status" status="cancelled" label={tStatus('cancelled')} />
        )
      }
      actions={
        <Button
          variant="soft"
          size="sm"
          href={`${NEW_INITIATIVE}?from=${item.id}`}
          aria-describedby={`initiative-${item.id}`}
          data-testid="teacher-initiative-repeat"
        >
          {t('repeat')}
        </Button>
      }
    />
  )
}
