// «Напоминание: …» for everybody in the list of an action: the evening before it and two hours ahead (P7-S11, N-14).
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { almatyClock, almatyDayStart, type DateRange } from '@/lib/almaty'
import { fieldOf, type Db } from './job'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** A day in Almaty always has 24 hours. */
const DAY = 24 * HOUR
const AHEAD = 2 * HOUR
/** The next tick */
const STEP = 15 * MINUTE
/** For ticks that came late or not at all: the reminder then comes at most this much later. */
const CATCH_UP = 30 * MINUTE

export type ReminderWindow = 'day_before' | '2h'

/** The starts that a run at `now` is about */
export function startsFor(window: ReminderWindow, now: Date): DateRange {
  if (window === 'day_before') {
    const tomorrow = almatyDayStart(now).getTime() + DAY
    return { from: new Date(tomorrow), to: new Date(tomorrow + DAY) }
  }
  const ahead = now.getTime() + AHEAD
  return { from: new Date(ahead - CATCH_UP), to: new Date(ahead + STEP) }
}

/**
 * Two hours ahead of an action at 09:45 everybody still sleeps, so it has no such reminder; one at 10:00 is the first that has.
 * The evening before has told them all.
 */
export const isRemindedTwoHoursAhead = (startsAt: string): boolean =>
  !almatyClock(new Date(Date.parse(startsAt) - AHEAD)).quiet

type Entry = {
  user_id: string
  status_changed_at: string
  initiatives: { id: string; title: string; starts_at: string; location: string | null }
}
type Told = { user_id: string; payload: unknown }
export type Reminder = {
  userIds: string[]
  payload: { initiative_id: string; title: string; starts_at: string; location: string | null; window: ReminderWindow }
}

/** One reminder per action, for those who have not had it yet. */
export function buildReminders(window: ReminderWindow, entries: readonly Entry[], told: readonly Told[]): Reminder[] {
  const key = (userId: string, initiativeId: unknown) => `${userId} ${initiativeId}`
  const done = new Set(
    told
      .filter(({ payload }) => fieldOf(payload, 'window') === window)
      .map(({ user_id, payload }) => key(user_id, fieldOf(payload, 'initiative_id'))),
  )
  const reminders = new Map<string, Reminder>()
  for (const { user_id, status_changed_at, initiatives: action } of entries) {
    if (done.has(key(user_id, action.id))) continue
    if (window === '2h') {
      if (!isRemindedTwoHoursAhead(action.starts_at)) continue
      // Who has joined since needs no reminder of what they did a moment ago.
      if (Date.parse(status_changed_at) > Date.parse(action.starts_at) - AHEAD) continue
    }
    const reminder = reminders.get(action.id)
    if (reminder) reminder.userIds.push(user_id)
    else {
      const { id, title, starts_at, location } = action
      reminders.set(id, { userIds: [user_id], payload: { initiative_id: id, title, starts_at, location, window } })
    }
  }
  return [...reminders.values()]
}

/** How many people were reminded */
export async function remind(db: Db, window: ReminderWindow, now: Date): Promise<number> {
  const { from, to } = startsFor(window, now)
  const [entries, told] = await Promise.all([
    everyRow('reminders.signups', (first, last) =>
      db
        .from('initiative_signups')
        .select('user_id, status_changed_at, initiatives!inner(id, title, starts_at, location)')
        .eq('status', 'registered')
        .eq('initiatives.status', 'published')
        .gte('initiatives.starts_at', from.toISOString())
        .lt('initiatives.starts_at', to.toISOString())
        .order('id')
        .range(first, last),
    ),
    // Half a day back and not further: when an action has moved to another day, its new date is worth a new reminder.
    everyRow('reminders.told', (first, last) =>
      db
        .from('notifications')
        .select('user_id, payload')
        .eq('kind', 'initiative.reminder')
        .gte('created_at', new Date(now.getTime() - DAY / 2).toISOString())
        .order('id')
        .range(first, last),
    ),
  ])
  const reminders = buildReminders(window, entries, told)
  for (const { userIds, payload } of reminders) {
    const { error } = await db.rpc('enqueue_notifications', {
      p_user_ids: userIds,
      p_kind: 'initiative.reminder',
      p_payload: payload,
      p_link: '/me/qr',
    })
    if (error) throw new Error(`reminders.write: ${error.code}`)
  }
  return reminders.reduce((sum, { userIds }) => sum + userIds.length, 0)
}
