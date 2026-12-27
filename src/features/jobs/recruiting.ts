// «В команду «…» нужен …»: teams that look for what a student can do (N-14). The rows are written in the evening and leave
// inside «Для тебя»; the Sunday digest reads the same calls.
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { isComplete } from '@/features/teams/queries'
import { rankTeamCalls } from '@/features/teams/rank'
import { fieldOf, type Db } from './job'

const HOUR = 3_600_000
/** Two evenings can lie up to 27 hours and 59 minutes apart: a cron fires within its hour. */
const NEW = 28 * HOUR
/** A team that adds a role on the next day is told about once. */
const TOLD = 48 * HOUR

export type Call = {
  id: string
  name: string
  schoolId: string
  /** Its new places that are still free */
  titles: string[]
  /** Members, and everybody who has applied already, whatever the answer was */
  involved: ReadonlySet<string>
}

/** Would this place suit them? As on Home («Кого ищут»), or because their skills name the very role. */
export function suits(title: string, skills: readonly string[]): boolean {
  const role = title.trim().toLowerCase()
  if (skills.some((skill) => skill.trim().toLowerCase() === role)) return true
  const [first] = rankTeamCalls(
    [
      { id: 'none', roles: [] },
      { id: 'role', roles: [{ title }] },
    ],
    skills,
  )
  return first!.id === 'role'
}

/** The first new place of this team that suits the student, null when there is none or they are in it already */
export function placeFor(call: Call, student: { id: string; schoolId: string | null; skills: readonly string[] }) {
  if (call.schoolId !== student.schoolId || call.involved.has(student.id)) return null
  return call.titles.find((title) => suits(title, student.skills)) ?? null
}

/** Teams that take people, with the places that were added since then. The last team that added one comes first. */
export async function readCalls(db: Db, since: Date): Promise<Call[]> {
  const teams = await everyRow('recruiting.teams', (from, to) =>
    db
      .from('teams')
      .select(
        `id, name, school_id, added:team_roles!inner(title, slots, filled_count, created_at),
         team_roles(slots, filled_count, is_open), team_members(user_id), team_applications(applicant_id),
         hackathon_teams(hackathons!hackathon_teams_hackathon_id_fkey(status, max_team_size))`,
      )
      .eq('is_recruiting', true)
      .neq('visibility', 'private')
      .eq('added.is_open', true)
      .gte('added.created_at', since.toISOString())
      .order('id')
      .range(from, to),
  )
  const latest = (team: (typeof teams)[number]) => Math.max(...team.added.map((role) => Date.parse(role.created_at)))
  return teams
    .filter((team) => {
      const hackathon = team.hackathon_teams?.hackathons
      // Once a hackathon runs nobody joins its teams any more (`private.team_frozen`).
      const isFrozen = hackathon && hackathon.status !== 'announced' && hackathon.status !== 'registration_open'
      return !isFrozen && !isComplete(team, hackathon)
    })
    .sort((a, b) => latest(b) - latest(a))
    .map((team) => ({
      id: team.id,
      name: team.name,
      schoolId: team.school_id,
      titles: team.added.filter((role) => role.filled_count < role.slots).map((role) => role.title),
      involved: new Set([
        ...team.team_members.map((member) => member.user_id),
        ...team.team_applications.map((application) => application.applicant_id),
      ]),
    }))
}

/** How many rows were written: one per student and team */
export async function announceCalls(db: Db, now: Date): Promise<number> {
  const calls = await readCalls(db, new Date(now.getTime() - NEW))
  if (calls.length === 0) return 0
  const [students, told] = await Promise.all([
    everyRow('recruiting.students', (from, to) =>
      db
        .from('profiles')
        .select('id, school_id, skills')
        .eq('role', 'student')
        .not('school_verified_at', 'is', null)
        .not('onboarded_at', 'is', null)
        .not('skills', 'eq', '{}')
        .order('id')
        .range(from, to),
    ),
    everyRow('recruiting.told', (from, to) =>
      db
        .from('notifications')
        .select('user_id, payload')
        .eq('kind', 'team.recruiting')
        .gte('created_at', new Date(now.getTime() - TOLD).toISOString())
        .order('id')
        .range(from, to),
    ),
  ])
  const done = new Set(told.map(({ user_id, payload }) => `${user_id} ${fieldOf(payload, 'team_id')}`))

  let written = 0
  for (const call of calls) {
    /** Who gets the same row: the place decides about its words */
    const byPlace = new Map<string, string[]>()
    for (const student of students) {
      if (done.has(`${student.id} ${call.id}`)) continue
      const place = placeFor(call, { ...student, schoolId: student.school_id })
      if (place) byPlace.set(place, [...(byPlace.get(place) ?? []), student.id])
    }
    for (const [role, userIds] of byPlace) {
      const { error } = await db.rpc('enqueue_notifications', {
        p_user_ids: userIds,
        p_kind: 'team.recruiting',
        p_payload: { team_id: call.id, team: call.name, role },
        p_link: `/teams/${call.id}`,
      })
      if (error) throw new Error(`recruiting.write: ${error.code}`)
      written += userIds.length
    }
  }
  return written
}
