// What a student can still take part in, asked in the moment of writing to them: an action can be cancelled, full or joined by now,
// a hackathon closed, a place taken. For «Для тебя» and for the digest of the week.
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { deriveJoinState } from '@/features/volunteer/join-state'
import type { Db } from './job'
import type { Reader } from './readers'

/** The published actions since then that this student could join on Home */
export async function readActions(db: Db, since: Date, now: Date) {
  const isNew = { from: since.toISOString(), now: now.toISOString() }
  const [actions, signups] = await Promise.all([
    everyRow('open.actions', (from, to) =>
      db
        .from('initiatives')
        .select(
          `id, school_id, category, status, starts_at, ends_at, signup_deadline, capacity, registered_count,
           waitlist_enabled, grade_min, grade_max`,
        )
        .eq('status', 'published')
        .neq('visibility', 'private')
        .gte('approved_at', isNew.from)
        .gt('starts_at', isNew.now)
        .order('id')
        .range(from, to),
    ),
    everyRow('open.signups', (from, to) =>
      db
        .from('initiative_signups')
        .select('initiative_id, user_id, initiatives!inner(id)')
        .neq('status', 'cancelled')
        .eq('initiatives.status', 'published')
        .gte('initiatives.approved_at', isNew.from)
        .gt('initiatives.starts_at', isNew.now)
        .order('id')
        .range(from, to),
    ),
  ])
  const joined = new Set(signups.map((signup) => `${signup.user_id} ${signup.initiative_id}`))
  return (student: Reader) =>
    actions.filter((action) => {
      if (action.school_id !== student.schoolId || joined.has(`${student.id} ${action.id}`)) return false
      const state = deriveJoinState({
        initiative: {
          status: action.status,
          startsAt: action.starts_at,
          endsAt: action.ends_at,
          signupDeadline: action.signup_deadline,
          capacity: action.capacity,
          registeredCount: action.registered_count,
          waitlistEnabled: action.waitlist_enabled,
          gradeMin: action.grade_min,
          gradeMax: action.grade_max,
          own: false,
        },
        mine: null,
        viewer: { isMember: student.isMember, grade: student.grade },
        now,
      })
      return ['open', 'waitlist', 'unconfirmed'].includes(state)
    })
}

/** The hackathons whose registration is open */
export const readHackathons = (db: Db, now: Date) =>
  everyRow('open.hackathons', (from, to) =>
    db
      .from('hackathons')
      .select('id')
      .eq('status', 'registration_open')
      .or(`registration_closes_at.is.null,registration_closes_at.gt.${now.toISOString()}`)
      .order('id')
      .range(from, to),
  )
