import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeader } from '@/components/ui/section-header'
import { StatusPill } from '@/components/ui/status-pill'
import { EventCard } from '@/components/volunteer/event-card'
import type { Feed, MyInitiatives, Proposal } from '../queries'
import type { EventCardItem } from '../types'
import { ShowMore } from './feed-more'
import { JoinButton } from './join-button'

type GroupProps = { title: string; name: string; children: ReactNode }

/** One heading with its cards: 2 columns from 768 px, 3 from 1440 px (docs/02 §7.6) */
function Group({ title, name, children }: GroupProps) {
  return (
    <section data-testid={`volunteer-group-${name}`} className="group/list">
      <SectionHeader title={title} className="group-first/list:mt-3 lg:group-first/list:mt-0" />
      {/* Cards of one row are equally tall */}
      <ul className="grid gap-3 md:grid-cols-2 md:[&>li>article]:h-full lg:gap-6 xl:grid-cols-3">{children}</ul>
    </section>
  )
}

/** «Все»: what is ahead, by day [F2.1]. */
export function FeedList({ feed }: { feed: Feed }) {
  const t = useTranslations('volunteer')
  const title = { today: t('feed.today'), week: t('thisWeek'), later: t('feed.later') }
  return (
    <>
      {feed.groups.map(({ key, items }) => (
        <Group key={key} name={key} title={title[key]}>
          {items.map((item) => (
            <li key={item.initiative.id}>
              <EventCard {...item} action={<JoinButton {...item} entry="feed" />} />
            </li>
          ))}
        </Group>
      ))}
      <ShowMore shown={feed.shown} total={feed.total} />
    </>
  )
}

/** «Мои»: own proposals, then the student's actions by what happens to them next. */
export function MineList({ mine }: { mine: MyInitiatives }) {
  const t = useTranslations('volunteer')
  const { proposals, soon, awaiting, past } = mine
  if (proposals.length + soon.length + awaiting.length + past.length === 0)
    return (
      <EmptyState
        art="sneaker"
        title={t('emptyMine')}
        body={t('emptyMineBody')}
        action={{ href: '/volunteer', children: t('emptyMineAction') }}
        data-testid="volunteer-mine-empty"
      />
    )
  const card = (item: EventCardItem, action?: ReactNode) => (
    <li key={item.initiative.id}>
      <EventCard {...item} action={action} />
    </li>
  )
  const over = <span className="text-small text-muted">{t('past')}</span>
  return (
    <>
      {proposals.length > 0 && (
        <Group name="proposals" title={t('feed.myProposals')}>
          {proposals.map((proposal) => card(proposal.item, <ProposalStatus {...proposal} />))}
        </Group>
      )}
      {soon.length > 0 && (
        <Group name="soon" title={t('feed.soon')}>
          {soon.map((item) => card(item))}
        </Group>
      )}
      {awaiting.length > 0 && (
        <Group name="awaiting" title={t('feed.awaiting')}>
          {awaiting.map((item) => card(item))}
        </Group>
      )}
      {past.length > 0 && (
        <Group name="past" title={t('feed.past')}>
          {past.map((item) => card(item, item.viewer === 'closed' ? over : undefined))}
        </Group>
      )}
    </>
  )
}

/** Where an own proposal stands, with the teacher's words when it came back (P3-S8). */
function ProposalStatus({ status, returnReason }: Proposal) {
  const t = useTranslations('volunteer')
  return (
    <>
      {returnReason && (
        <p className="w-full text-small wrap-break-word text-ink">{t('detail.returned', { reason: returnReason })}</p>
      )}
      <StatusPill
        kind="initiative_status"
        status={status}
        label={status === 'draft' ? t('initiativeStatus.draft') : t('awaitApproval')}
      />
    </>
  )
}
