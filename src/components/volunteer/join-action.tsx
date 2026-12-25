import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { StatusPill } from '@/components/ui/status-pill'
import { TextLink } from '@/components/ui/text-link'
import type { EventCardInitiative, EventCardViewer } from '@/features/volunteer/types'

/** What a join button needs to know about its action; an `EventCardInitiative` fits. */
export type JoinTarget = Pick<
  EventCardInitiative,
  'id' | 'title' | 'capacity' | 'taken' | 'waitlistEnabled' | 'isToday' | 'gradeMin' | 'gradeMax'
>

/** The grades of `initiatives_grade_min_ck`: a limit with one end is printed with the other */
const FIRST_GRADE = 1
const LAST_GRADE = 12

export const isFull = ({ capacity, taken }: Pick<JoinTarget, 'capacity' | 'taken'>) =>
  capacity !== null && taken >= capacity

/** Marks what takes the focus once the button that was pressed has gone (`JoinButton`). */
export const JOIN_STATUS = 'data-join-status'
const statusFocus = { [JOIN_STATUS]: '', tabIndex: -1 }

type ViewerPillProps = {
  viewer: EventCardViewer
  size?: 'sm' | 'md'
  /** Can take the focus from script; not inside a link */
  focusable?: boolean
}

/** The signup as a pill, or nothing for a viewer without one. */
export function ViewerPill({ viewer, size = 'sm', focusable = false }: ViewerPillProps) {
  const t = useTranslations('volunteer')
  const own = { size, 'data-testid': 'volunteer-status-pill', ...(focusable && statusFocus) }
  switch (viewer) {
    case 'registered':
      return <StatusPill kind="signup_status" status="registered" label={t('status.registered')} {...own} />
    case 'waitlisted':
      return <StatusPill kind="signup_status" status="waitlisted" label={t('status.waitlisted')} {...own} />
    case 'pending':
      return <StatusPill kind="signup_status" status="attended" label={t('status.attended')} {...own} />
    case 'confirmed':
      return <StatusPill kind="signup_status" status="attended" confirmed label={t('status.confirmed')} {...own} />
    case 'cancelled':
      return <StatusPill kind="initiative_status" status="cancelled" label={t('initiativeStatus.cancelled')} {...own} />
    default:
      return null
  }
}

export type JoinActionProps = {
  initiative: JoinTarget
  viewer: EventCardViewer
  waitlistPosition?: number | null
  /** Without it an open action offers no button */
  onJoin?: () => void
  /** Opens «Подтверди школу» */
  onConfirmSchool?: () => void
  pending?: boolean
  /** `sm` on a card · `lg`: the one ink button of the detail page */
  size?: 'sm' | 'lg'
}

/** The right side of an `EventCard` by viewer state (docs/02 §5.7.1). Its buttons lie above the card's link. */
export function JoinAction({
  initiative,
  viewer,
  waitlistPosition = null,
  onJoin,
  onConfirmSchool,
  pending = false,
  size = 'sm',
}: JoinActionProps) {
  const t = useTranslations('volunteer')
  const card = size === 'sm'
  const { title, gradeMin, gradeMax } = initiative
  // A white button on a mist card would vanish on the white card of the desktop pages
  const quiet = card
    ? 'z-10 lg:not-in-data-[surface=white]:bg-mist lg:not-in-data-[surface=white]:hover:bg-line lg:not-in-data-[surface=white]:active:bg-line'
    : ''
  const words = (text: string, testId?: string) => (
    <span className="rounded-badge text-small text-muted" data-testid={testId} {...statusFocus}>
      {text}
    </span>
  )

  if (viewer === 'none') {
    const full = isFull(initiative)
    if (full && !initiative.waitlistEnabled) return words(t('full'))
    if (!onJoin) return null
    // On a card the name says which action (the visible words come first, WCAG 2.5.3)
    return full ? (
      <Button
        variant={card ? 'white' : 'soft'}
        size={size}
        block={!card}
        loading={pending}
        onClick={onJoin}
        aria-label={card && !pending ? t('waitlistNamed', { title }) : undefined}
        className={quiet}
        data-testid="volunteer-waitlist-button"
      >
        {t('waitlist')}
      </Button>
    ) : (
      <Button
        size={size}
        block={!card}
        loading={pending}
        onClick={onJoin}
        aria-label={card && !pending ? t('joinNamed', { title }) : undefined}
        className={card ? 'z-10' : undefined}
        data-testid="volunteer-join-button"
      >
        {t('join')}
      </Button>
    )
  }
  if (viewer === 'unconfirmed') {
    if (!onConfirmSchool) return null
    return (
      <Button
        variant={card ? 'white' : 'ink'}
        size={size}
        block={!card}
        loading={pending}
        onClick={onConfirmSchool}
        className={quiet}
        data-testid="volunteer-confirm-school"
      >
        {t('verifyToJoin')}
      </Button>
    )
  }
  if (viewer === 'ineligible') {
    if (gradeMin === null && gradeMax === null) return words(t('closed'))
    const from = gradeMin ?? FIRST_GRADE
    const to = gradeMax ?? LAST_GRADE
    return words(
      from === to ? t('gradeLimitOne', { grade: from }) : t('gradeLimit', { from, to }),
      'volunteer-grade-limit',
    )
  }
  if (viewer === 'closed') return words(t('closed'))
  const place = viewer === 'waitlisted' && waitlistPosition !== null && (
    <span className="text-small text-muted" data-testid="volunteer-wait-position">
      {t('waitPosition', { n: waitlistPosition })}
    </span>
  )
  return (
    <>
      {viewer === 'registered' && initiative.isToday && (
        <TextLink href="/me/qr" className="relative z-10 -my-2">
          {t('myQr')}
        </TextLink>
      )}
      {/* On a card the pills stand at the right edge, one under another; on the page the state opens the line */}
      {card && place}
      <ViewerPill viewer={viewer} size={card ? 'sm' : 'md'} focusable />
      {!card && place}
    </>
  )
}
