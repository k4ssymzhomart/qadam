import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { CARD_LINK, Card } from '@/components/ui/card'
import { ListRow } from '@/components/ui/list-row'
import { Tag } from '@/components/ui/tag'
import { categories } from '@/config/categories'
import type { EventCardInitiative, EventCardViewer } from '@/features/volunteer/types'
import { JoinAction, ViewerPill } from './join-action'
import { OrganiserLine } from './organiser-line'
import { PlacesText } from './places-text'

type EventCardProps = {
  initiative: EventCardInitiative
  viewer: EventCardViewer
  /** «Место в очереди: {n}» of a waitlisted viewer */
  waitlistPosition?: number | null
  /** feed (default) · compact: a row with a date block, /home · preview: the feed card, inert, in the form */
  variant?: 'feed' | 'compact' | 'preview'
  /** Takes the place of the state's own button or pill: a `JoinButton`, an own draft's pill, a guest CTA */
  action?: ReactNode
  onJoin?: () => void
  onConfirmSchool?: () => void
  pending?: boolean
  /** Feed: `h2` when the page has no group headings */
  titleAs?: 'h2' | 'h3'
  /** Compact: `li` inside a list, so the rows get their dividers */
  as?: 'div' | 'li'
}

const artOf = (category: EventCardInitiative['category']) =>
  categories.find((c) => c.key === category)?.art ?? 'megaphone'

/** After the action nobody waits for a place any more */
const FINISHED: readonly EventCardViewer[] = ['pending', 'confirmed', 'cancelled', 'closed']

/**
 * One volunteer action (docs/02 §5.7.1). The title is the card's link, stretched over it; the action on the right is
 * its sibling and lies above it. On the mist desktop pages the card turns white like every card there; on a white one
 * (`data-surface="white"` around it, /home) it stays mist.
 */
export function EventCard({ variant = 'feed', ...props }: EventCardProps) {
  if (variant === 'compact') return <CompactCard {...props} />
  if (variant === 'preview')
    return (
      <div inert>
        <FeedCard {...props} preview />
      </div>
    )
  return <FeedCard {...props} />
}

type InnerProps = Omit<EventCardProps, 'variant'>

function FeedCard({
  initiative,
  viewer,
  waitlistPosition,
  action,
  onJoin,
  onConfirmSchool,
  pending,
  titleAs: Title = 'h3',
  preview = false,
}: InnerProps & { preview?: boolean }) {
  const t = useTranslations('volunteer')
  const { id, href, title, category, format, dateLabel, hoursLabel, capacity, taken, organiser } = initiative
  return (
    <Card
      as="article"
      interactive
      data-testid="initiative-card"
      data-id={id}
      // isolate: its buttons lie above the link, not above the sticky bars of the page
      className="@container isolate gap-3 lg:not-in-data-[surface=white]:bg-white lg:not-in-data-[surface=white]:hover:bg-white lg:not-in-data-[surface=white]:hover:ring-1 lg:not-in-data-[surface=white]:hover:ring-line lg:not-in-data-[surface=white]:hover:ring-inset"
    >
      {/* 17rem: a phone of 320 px; two lines would cut plain titles there. 14rem: text at 200 %, the words no longer fit
          beside the picture and nothing is cut. */}
      <div className="flex items-start gap-3.5 @max-[14rem]:flex-col @max-[14rem]:hyphens-auto">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-field bg-lilac">
          <Art name={artOf(category)} size={40} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 @max-[14rem]:w-full">
          <p className="text-small text-muted">{dateLabel}</p>
          <Title className="text-heading wrap-break-word">
            <Link href={href} className={CARD_LINK}>
              <span className="line-clamp-2 @max-[17rem]:line-clamp-3 @max-[14rem]:line-clamp-none">{title}</span>
            </Link>
          </Title>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Tag
          tone="swap"
          label={t(`format.${format}`)}
          className="lg:not-in-data-[surface=white]:bg-mist lg:not-in-data-[surface=white]:text-muted"
        />
        {hoursLabel !== null && <Tag tone="skill" label={t('hours', { n: hoursLabel })} />}
        <PlacesText capacity={capacity} taken={taken} finished={FINISHED.includes(viewer)} />
      </div>
      {/* min-h: a row with a pill is as tall as one with a button, so the card does not jump after joining */}
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2.5 @max-[14rem]:hyphens-auto empty:hidden">
        {/* min-w-min: at least as wide as its longest word, or the pill goes under it */}
        <OrganiserLine organiser={organiser} className="min-w-min flex-[1_1_8rem] @max-[14rem]:min-w-0" />
        {!preview && (
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-x-3 gap-y-1.5 empty:hidden">
            {action ?? (
              <JoinAction
                initiative={initiative}
                viewer={viewer}
                waitlistPosition={waitlistPosition}
                onJoin={onJoin}
                onConfirmSchool={onConfirmSchool}
                pending={pending}
              />
            )}
          </div>
        )}
      </div>
    </Card>
  )
}

const WITH_PILL: readonly EventCardViewer[] = ['registered', 'waitlisted', 'pending', 'confirmed', 'cancelled']

function CompactCard({ initiative, viewer, waitlistPosition, action, as }: InnerProps) {
  const t = useTranslations('volunteer')
  const { id, href, title, day, month, timeLabel } = initiative
  const end = action ?? (WITH_PILL.includes(viewer) ? <ViewerPill viewer={viewer} /> : null)
  return (
    <ListRow
      as={as}
      data-testid="initiative-card"
      data-id={id}
      href={href}
      leading={
        <span className="flex size-12 flex-col items-center justify-center rounded-field bg-lilac">
          <span className="text-heading tabular-nums">{day}</span>
          <span className="text-small">{month}</span>
        </span>
      }
      label={
        // container: large text shows the whole title
        <span className="@container block">
          <span className="line-clamp-2 @max-[10rem]:line-clamp-none">{title}</span>
        </span>
      }
      sublabel={
        <>
          {timeLabel}
          {viewer === 'waitlisted' && waitlistPosition != null && <> · {t('waitPosition', { n: waitlistPosition })}</>}
        </>
      }
      trailing={end ? 'tag' : 'chevron'}
      trailingContent={end}
    />
  )
}
