// The daily word to the staff about what waits (US-NOTIF-03, N-32, N-33, N-36 to N-38): one row for each person and kind,
// however much there is of it.
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { almatyDayStart } from '@/lib/almaty'
import {
  DAY,
  dutiesOf,
  readStaff,
  readWaitingLists,
  readWaitingWorks,
  waited,
  type Staff,
  type Waiting,
  type WaitingList,
} from './duty'
import type { Db } from './job'

const KINDS = [
  'review.overdue',
  'confirm.pending',
  'proposal.pending',
  'membership.requested',
  'consent.requested',
] as const
type Kind = (typeof KINDS)[number]
export type Nudge = { userId: string; kind: Kind; payload: Record<string, string | number>; link: string }

export type NudgeFacts = {
  staff: readonly Staff[]
  works: readonly Waiting[]
  lists: readonly WaitingList[]
  proposals: readonly Waiting[]
  /** The school of each student who waits to be confirmed */
  newcomers: readonly string[]
  /** The school of each student who has just asked to have the parents' consent recorded */
  consents: readonly string[]
}

const tally = (values: readonly string[]) => {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts]
}

export function buildNudges(facts: NudgeFacts, now: Date): Nudge[] {
  const { whoseTurn, deputiesOf } = dutiesOf(facts.staff, now)
  /** What has waited longer than `limit`, by the person whose turn it is */
  function shares<T extends Waiting>(items: readonly T[], limit: number, deputiesAfter?: number): [string, T[]][] {
    const byPerson = new Map<string, T[]>()
    for (const item of items.filter((one) => waited(one, now) > limit))
      for (const id of whoseTurn(item, deputiesAfter)) byPerson.set(id, [...(byPerson.get(id) ?? []), item])
    return [...byPerson]
  }
  const forDeputies = (kind: Kind, schools: readonly string[]) =>
    tally(schools).flatMap(([schoolId, count]) =>
      deputiesOf(schoolId).map((userId) => ({
        userId,
        kind,
        payload: { count },
        link: '/teacher/school?view=students',
      })),
    )

  return [
    ...shares(facts.works, 3 * DAY).map(([userId, works]): Nudge => {
      // «Ждут проверки дольше 7 дней: 4» has to be true of all four
      const days = works.every((work) => waited(work, now) > 7 * DAY) ? 7 : 3
      return { userId, kind: 'review.overdue', payload: { count: works.length, days }, link: '/teacher/reviews' }
    }),
    ...shares(facts.lists, DAY).map(([userId, lists]): Nudge => {
      // One row names one action: the one that is over the longest
      const { id, title, since } = lists.reduce((a, b) => (Date.parse(b.since) < Date.parse(a.since) ? b : a))
      const days = Math.floor((now.getTime() - Date.parse(since)) / DAY)
      return {
        userId,
        kind: 'confirm.pending',
        payload: { initiative_id: id, title, days },
        link: `/teacher/initiatives/${id}`,
      }
    }),
    ...shares(facts.proposals, 3 * DAY, Infinity).map(([userId, proposals]): Nudge => ({
      userId,
      kind: 'proposal.pending',
      payload: { count: proposals.length },
      link: '/teacher/initiatives?seg=pending',
    })),
    ...forDeputies('membership.requested', facts.newcomers),
    ...forDeputies('consent.requested', facts.consents),
  ]
}

/**
 * Two mornings can lie further apart than a day: a cron fires within its hour. Whoever asked four hours before the last
 * nudge and still waits is counted twice; nobody is left out.
 */
const CONSENT_WINDOW = 28 * 3_600_000

async function readFacts(db: Db, now: Date): Promise<NudgeFacts> {
  const [staff, works, lists, proposals, newcomers, consents] = await Promise.all([
    readStaff(db),
    readWaitingWorks(db),
    readWaitingLists(db, now),
    everyRow('nudges.proposals', (from, to) =>
      db
        .from('initiatives')
        .select('school_id, preferred_curator_id, updated_at')
        .eq('status', 'pending_approval')
        .order('id')
        .range(from, to),
    ),
    // The same people as «Ждут подтверждения» in the school hub (`waitingStudents`, src/features/admin/queries.ts)
    everyRow('nudges.newcomers', (from, to) =>
      db
        .from('profile_private')
        .select('user_id, profiles!profile_private_user_id_fkey!inner(school_id)')
        .eq('profiles.role', 'student')
        .not('profiles.school_id', 'is', null)
        .not('profiles.onboarded_at', 'is', null)
        .is('profiles.school_verified_at', null)
        .is('membership_declined_at', null)
        .order('user_id')
        .range(from, to),
    ),
    everyRow('nudges.consents', (from, to) =>
      db
        .from('profile_private')
        .select('user_id, profiles!profile_private_user_id_fkey!inner(school_id)')
        .eq('profiles.role', 'student')
        .not('profiles.school_id', 'is', null)
        .gte('consent_requested_at', new Date(now.getTime() - CONSENT_WINDOW).toISOString())
        .is('guardian_consent_at', null)
        .order('user_id')
        .range(from, to),
    ),
  ])
  return {
    staff,
    works,
    lists,
    proposals: proposals.map((one) => ({
      schoolId: one.school_id,
      askedId: one.preferred_curator_id,
      since: one.updated_at, // nothing says when it was sent, only when the student has last saved it
    })),
    newcomers: newcomers.map((one) => one.profiles.school_id!),
    consents: consents.map((one) => one.profiles.school_id!),
  }
}

/** How many rows were written. Whoever has read of a kind today does not read of it again, so a second run adds nothing. */
export async function nudgeStaff(db: Db, now: Date): Promise<number> {
  const [facts, today] = await Promise.all([
    readFacts(db, now),
    everyRow('nudges.today', (from, to) =>
      db
        .from('notifications')
        .select('user_id, kind')
        .in('kind', [...KINDS])
        .gte('created_at', almatyDayStart(now).toISOString())
        .order('id')
        .range(from, to),
    ),
  ])
  const told = new Set(today.map((row) => `${row.kind} ${row.user_id}`))
  const nudges = buildNudges(facts, now).filter(({ kind, userId }) => !told.has(`${kind} ${userId}`))
  for (const { userId, kind, payload, link } of nudges) {
    const { error } = await db.rpc('enqueue_notifications', {
      p_user_ids: [userId],
      p_kind: kind,
      p_payload: payload,
      p_link: link,
    })
    if (error) throw new Error(`nudges.write: ${error.code}`)
  }
  return nudges.length
}
