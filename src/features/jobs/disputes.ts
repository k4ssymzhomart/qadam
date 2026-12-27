// «Часы не совпадают»: when nobody has answered a student within a week, the deputies hear of it too (P7 §5.9).
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { DAY, dutiesOf, readStaff, type Staff } from './duty'
import { fieldOf, type Db } from './job'

const AFTER = 7 * DAY
/** Two days wide, for a day without a tick */
const UNTIL = 9 * DAY

type Dispute = {
  id: string
  user_id: string
  disputed_at: string | null
  initiatives: { id: string; title: string; school_id: string }
}
export type DisputeFacts = {
  staff: readonly Staff[]
  disputes: readonly Dispute[]
  /** Hours that somebody has corrected since */
  corrections: readonly { user_id: string; initiative_id: string | null; created_at: string }[]
  /** Who has read of which dispute: the curator, or the deputies when there was none */
  told: readonly { user_id: string; payload: unknown }[]
}

/** Per dispute the deputies who have not heard of it. A corrected one is settled. */
export function buildEscalations({ staff, disputes, corrections, told }: DisputeFacts, now: Date) {
  const { deputiesOf } = dutiesOf(staff, now)
  const heard = new Set(told.map(({ user_id, payload }) => `${user_id} ${fieldOf(payload, 'signup_id')}`))
  const isSettled = ({ user_id, disputed_at, initiatives }: Dispute) =>
    corrections.some(
      (one) =>
        one.user_id === user_id &&
        one.initiative_id === initiatives.id &&
        Date.parse(one.created_at) > Date.parse(disputed_at!),
    )
  return disputes
    .filter((dispute) => !isSettled(dispute))
    .map(({ id, initiatives: { id: initiative_id, title, school_id } }) => ({
      userIds: deputiesOf(school_id).filter((deputy) => !heard.has(`${deputy} ${id}`)),
      // As `dispute_hours` writes it
      payload: { initiative_id, signup_id: id, title },
    }))
    .filter(({ userIds }) => userIds.length > 0)
}

/** How many rows were written */
export async function escalateDisputes(db: Db, now: Date): Promise<number> {
  const since = new Date(now.getTime() - UNTIL).toISOString()
  const [staff, disputes, corrections, told] = await Promise.all([
    readStaff(db),
    everyRow('disputes.open', (from, to) =>
      db
        .from('initiative_signups')
        .select('id, user_id, disputed_at, initiatives!inner(id, title, school_id)')
        .gte('disputed_at', since)
        .lt('disputed_at', new Date(now.getTime() - AFTER).toISOString())
        .order('id')
        .range(from, to),
    ),
    everyRow('disputes.corrections', (from, to) =>
      db
        .from('hours_ledger')
        .select('user_id, initiative_id, created_at')
        .eq('kind', 'adjustment')
        .gte('created_at', since)
        .order('id')
        .range(from, to),
    ),
    everyRow('disputes.told', (from, to) =>
      db
        .from('notifications')
        .select('user_id, payload')
        .eq('kind', 'hours.dispute')
        .gte('created_at', since)
        .order('id')
        .range(from, to),
    ),
  ])
  const escalations = buildEscalations({ staff, disputes, corrections, told }, now)
  for (const { userIds, payload } of escalations) {
    const { error } = await db.rpc('enqueue_notifications', {
      p_user_ids: userIds,
      p_kind: 'hours.dispute',
      p_payload: payload,
      p_link: `/teacher/initiatives/${payload.initiative_id}`,
    })
    if (error) throw new Error(`disputes.write: ${error.code}`)
  }
  return escalations.reduce((sum, { userIds }) => sum + userIds.length, 0)
}
