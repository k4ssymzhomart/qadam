// Who has to look at something that waits (docs/01 §10.3, docs/03 §12.2). The nudges and the teachers' digest count by the
// same rules, so a teacher never reads two different numbers.
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import type { Db } from './job'

export const DAY = 24 * 3_600_000
const WEEK = 7 * DAY

/** A verified teacher or deputy. Nobody else is ever nudged. */
export type Staff = { id: string; schoolId: string; isDeputy: boolean }
export type Waiting = {
  schoolId: string
  /** The reviewer who was chosen, the curator of an action: they may have left or lost their access since */
  askedId: string | null
  since: string
}
export type WaitingList = Waiting & { id: string; title: string }

export const waited = ({ since }: Waiting, now: Date): number => now.getTime() - Date.parse(since)

export function dutiesOf(staff: readonly Staff[], now: Date) {
  const schoolOf = new Map(staff.map((one) => [one.id, one.schoolId]))
  const deputiesOf = (schoolId: string): string[] =>
    staff.filter((one) => one.isDeputy && one.schoolId === schoolId).map((one) => one.id)
  return {
    deputiesOf,
    /** The person who was asked, as long as they are staff of that school, else its deputies; in time the deputies too. */
    whoseTurn(item: Waiting, deputiesAfter = WEEK): string[] {
      const asked = item.askedId !== null && schoolOf.get(item.askedId) === item.schoolId ? [item.askedId] : []
      if (asked.length > 0 && waited(item, now) <= deputiesAfter) return asked
      return [...new Set([...asked, ...deputiesOf(item.schoolId)])]
    },
  }
}

export async function readStaff(db: Db): Promise<Staff[]> {
  const rows = await everyRow('duty.staff', (from, to) =>
    db
      .from('profiles')
      .select('id, school_id, role')
      .in('role', ['teacher', 'school_admin'])
      .eq('teacher_status', 'verified')
      .not('school_id', 'is', null)
      .order('id')
      .range(from, to),
  )
  return rows.map(({ id, school_id, role }) => ({ id, schoolId: school_id!, isDeputy: role === 'school_admin' }))
}

/** Works that wait for a decision, as in the teacher's inbox */
export async function readWaitingWorks(db: Db): Promise<Waiting[]> {
  const rows = await everyRow('duty.works', (from, to) =>
    db
      .from('works')
      .select('school_id, reviewer_id, submitted_at')
      .eq('status', 'submitted')
      .not('submitted_at', 'is', null)
      .order('id')
      .range(from, to),
  )
  return rows.map((work) => ({ schoolId: work.school_id, askedId: work.reviewer_id, since: work.submitted_at! }))
}

/** Actions that are over while somebody who came is not confirmed yet, as in the inbox. An empty list waits for nobody. */
export async function readWaitingLists(db: Db, now: Date): Promise<WaitingList[]> {
  const rows = await everyRow('duty.lists', (from, to) =>
    db
      .from('initiatives')
      .select(
        'id, title, school_id, ends_at, created_by, approved_by, proposed_by_student, initiative_signups!inner(id)',
      )
      .eq('status', 'published')
      .lte('ends_at', now.toISOString())
      .eq('initiative_signups.status', 'attended')
      .is('initiative_signups.confirmed_at', null)
      .limit(1, { referencedTable: 'initiative_signups' })
      .order('id')
      .range(from, to),
  )
  return rows.map((one) => ({
    id: one.id,
    title: one.title,
    schoolId: one.school_id,
    // Who approved a student's proposal is its curator
    askedId: one.proposed_by_student ? one.approved_by : one.created_by,
    since: one.ends_at,
  }))
}
