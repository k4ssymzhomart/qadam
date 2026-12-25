// What a student sees and may do with an action (P3 §5.8, docs/02 §7.7). The database decides again on every tap.
import { toMs, type Instant } from '@/lib/almaty'
import type { EventCardViewer, InitiativeStatus, JoinState, SignupStatus } from './types'

export type JoinInitiative = {
  status: InitiativeStatus
  startsAt: Instant
  endsAt: Instant
  signupDeadline: Instant | null
  /** null = no limit */
  capacity: number | null
  registeredCount: number
  waitlistEnabled: boolean
  gradeMin: number | null
  gradeMax: number | null
  /** This viewer proposed it */
  own: boolean
}
export type JoinMine = { status: SignupStatus; confirmedAt: string | null } | null
export type JoinViewer = { isMember: boolean; grade: number | null }

/** The same rule as `join_initiative`: with limits, a student without a grade is outside them. */
function outsideGrades({ gradeMin, gradeMax }: JoinInitiative, grade: number | null): boolean {
  if (gradeMin === null && gradeMax === null) return false
  return grade === null || grade < (gradeMin ?? grade) || grade > (gradeMax ?? grade)
}

/** The first reason that applies wins, in the order of P3 §5.8. */
export function deriveJoinState({
  initiative,
  mine,
  viewer,
  now,
}: {
  initiative: JoinInitiative
  mine: JoinMine
  viewer: JoinViewer
  now: Date
}): JoinState {
  const { status, own, capacity } = initiative
  if (own && status === 'pending_approval') return 'ownPending'
  if (own && status === 'draft') return 'ownDraft'
  if (status === 'cancelled') return 'cancelled'
  if (mine?.status === 'attended') return mine.confirmedAt ? 'confirmed' : 'pending'

  // Nobody marked the student: a registration means nothing any more once the action is over. Until then the QR may
  // still be scanned, also after a mark was taken back (`no_show`).
  const over = status === 'completed' || now.getTime() >= toMs(initiative.endsAt)
  if (!over && (mine?.status === 'registered' || mine?.status === 'no_show')) return 'registered'
  if (!over && mine?.status === 'waitlisted') return 'waitlisted'
  if (over) return 'past'

  if (!viewer.isMember) return 'unconfirmed'
  if (outsideGrades(initiative, viewer.grade)) return 'ineligible'
  if (status !== 'published' || now.getTime() >= toMs(initiative.signupDeadline ?? initiative.startsAt)) return 'closed'
  if (capacity !== null && initiative.registeredCount >= capacity)
    return initiative.waitlistEnabled ? 'waitlist' : 'full'
  return 'open'
}

const CARD: Record<JoinState, EventCardViewer> = {
  open: 'none',
  waitlist: 'none',
  full: 'none',
  unconfirmed: 'unconfirmed',
  registered: 'registered',
  waitlisted: 'waitlisted',
  pending: 'pending',
  confirmed: 'confirmed',
  cancelled: 'cancelled',
  ineligible: 'ineligible',
  past: 'closed',
  closed: 'closed',
  // Own proposals bring their own action («Исправить и отправить снова»); the card itself offers none.
  ownPending: 'closed',
  ownDraft: 'closed',
}
/** The card tells open, waitlist and full apart by its places (docs/02 §5.7.1). */
export const toEventCardViewer = (state: JoinState): EventCardViewer => CARD[state]
