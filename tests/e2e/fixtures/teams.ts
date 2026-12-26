// Fresh teams, applications and hackathons for specs that change data (P4 §9.1), on the local stack only. The service
// client is not `authenticated`: a row can begin in any status and nobody is told about it, but who fits into a team and
// the order of the statuses hold for it like for everybody. Open calls and hackathons stand in the lists of the whole
// school, so `dropTeams` takes everything away again after each test.
import type { Page } from '@playwright/test'
import type { Database } from '../../../src/lib/supabase/types'
import { uniqueWord } from './actions'
import { createParticipant, DAY, HOUR, inMinutes, type Participant } from './attendance'
import { BINOM, createTeacher, service, type TestUser } from './users'

type Tables = Database['public']['Tables']
type Enums = Database['public']['Enums']
type HackathonStatus = Enums['hackathon_status']
type Id = { id: string }

// People -----------------------------------------------------------------------------------------------------

/** Who was made for the running test: their teams, works and hackathons go with it. */
const people: string[] = []
const remember = <T extends TestUser>(person: T): T => {
  people.push(person.id)
  return person
}

/** A student with names nobody else has, so that a row of a list is theirs, and a client that acts as them. */
export const newStudent = async (options?: { grade?: number; verified?: boolean }): Promise<Participant> =>
  remember(await createParticipant(options))
type Tuple<N extends number, T extends Participant[] = []> = T['length'] extends N ? T : Tuple<N, [...T, Participant]>
/** `const [lead, designer] = await newStudents(2)` */
export const newStudents = <N extends number>(n: N) =>
  Promise.all(Array.from({ length: n }, () => newStudent())) as Promise<Tuple<N>>
export const newTeacher = async (): Promise<TestUser> => remember(await createTeacher('verified'))

let organiserOfWorker: Promise<TestUser> | undefined
/** One verified teacher per worker, for the hackathons of tests that do not sign in as their organiser. */
const anyTeacher = () => (organiserOfWorker ??= createTeacher('verified'))

// Teams ------------------------------------------------------------------------------------------------------

export type TestTeam = {
  id: string
  name: string
  owner: TestUser
  /** By the title of the role */
  roles: Record<string, string>
}
type TeamOptions = Omit<Partial<Tables['teams']['Insert']>, 'school_id' | 'owner_id' | 'hackathon_id'> & {
  /** `title` is the key of a preset (`designer`) or words; `who` has the role already */
  roles?: { title: string; slots?: number; line?: string; who?: Participant[] }[]
  /** In the team without a role */
  members?: Participant[]
}

/** An open call by default, led by its owner; the others have joined in the order they are given here. */
export async function createTeam(
  owner: TestUser,
  { roles = [], members = [], ...columns }: TeamOptions = {},
): Promise<TestTeam> {
  const { data: team, error } = await service
    .from('teams')
    .insert({ school_id: BINOM, owner_id: owner.id, name: `Команда ${uniqueWord()}`, ...columns })
    .select('id, name')
    .single()
  if (error) throw error

  const ids: TestTeam['roles'] = {}
  for (const [i, { title, slots = 1, line, who = [] }] of roles.entries()) {
    const { data, error: refused } = await service
      .from('team_roles')
      .insert({
        team_id: team.id,
        title,
        description: line,
        slots,
        // Kept by the RPCs and by nobody else, so it has to be right from the start
        filled_count: who.length,
        is_open: who.length < slots,
        sort_order: i,
      })
      .select('id')
      .single()
    if (refused) throw refused
    ids[title] = data.id
  }

  const joining = [
    ...roles.flatMap(({ title, who = [] }) => who.map(({ id }) => ({ id, title }))),
    ...members.map(({ id }) => ({ id, title: null })),
  ]
  for (const [i, { id, title }] of joining.entries()) {
    const { error: refused } = await service.from('team_members').insert({
      team_id: team.id,
      user_id: id,
      team_role_id: title && ids[title],
      role_title: title,
      joined_at: inMinutes(i - HOUR),
    })
    if (refused) throw refused
  }
  return { ...team, owner, roles: ids }
}

/** Who is in the team, in the order they came, with the role as the database has it. */
export async function membersOf(team: Id) {
  const { data, error } = await service
    .from('team_members')
    .select('user_id, is_lead, role_title')
    .eq('team_id', team.id)
    .order('joined_at')
  if (error) throw error
  return data
}
export async function teamRow(team: Id) {
  const { data, error } = await service
    .from('teams')
    .select('owner_id, is_recruiting, hackathon_id, visibility')
    .eq('id', team.id)
    .single()
  if (error) throw error
  return data
}
export async function rolesOf(team: Id) {
  const { data, error } = await service
    .from('team_roles')
    .select('title, slots, filled_count, is_open')
    .eq('team_id', team.id)
    .order('sort_order')
  if (error) throw error
  return data
}

// Applications -----------------------------------------------------------------------------------------------

type ApplicationOptions = {
  /** The title of one of the team's roles; without it the student is ready for any */
  role?: string
  message?: string
  status?: Enums['application_status']
}

/** An application in any status, without the notification that `apply_to_team` sends. Answers its id. */
export async function addApplication(
  team: TestTeam,
  student: Id,
  { role, message, status = 'pending' }: ApplicationOptions = {},
): Promise<string> {
  const { data, error } = await service
    .from('team_applications')
    .insert({
      team_id: team.id,
      team_role_id: role ? team.roles[role]! : null,
      applicant_id: student.id,
      message,
      status,
      ...((status === 'accepted' || status === 'declined') && {
        decided_by: team.owner.id,
        decided_at: new Date().toISOString(),
      }),
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

/** All applications of a student to a team, the oldest first. */
export async function applicationsOf(team: Id, student: Id) {
  const { data, error } = await service
    .from('team_applications')
    .select('status, message, decided_by')
    .eq('team_id', team.id)
    .eq('applicant_id', student.id)
    .order('created_at')
  if (error) throw error
  return data
}

// Hackathons -------------------------------------------------------------------------------------------------

export type TestHackathon = Pick<Tables['hackathons']['Row'], 'id' | 'title'>
type HackathonOptions = Omit<Partial<Tables['hackathons']['Insert']>, 'school_id' | 'created_by'> & {
  /** Who signs in as its organiser; any teacher of the school could */
  teacher?: TestUser
}

/** In minutes from now: when a hackathon in this status begins and ends. */
const TIMES: Record<HackathonStatus, [starts: number, ends: number]> = {
  announced: [7 * DAY, 9 * DAY],
  registration_open: [7 * DAY, 9 * DAY],
  in_progress: [-HOUR, 2 * DAY],
  judging: [-3 * DAY, -HOUR],
  finished: [-5 * DAY, -3 * DAY],
}

/**
 * For the school only, teams of 2–5, in any status. Written past `set_hackathon_status`: that one tells every student of
 * the school about it.
 */
export async function createHackathon({
  teacher,
  status = 'registration_open',
  ...columns
}: HackathonOptions = {}): Promise<TestHackathon> {
  const [starts, ends] = TIMES[status]
  const { data, error } = await service
    .from('hackathons')
    .insert({
      school_id: BINOM,
      created_by: (teacher ?? (await anyTeacher())).id,
      title: `Хакатон ${uniqueWord()}`,
      summary: 'Два дня решаем задачи города.',
      description: 'Соберите команду и покажите рабочий прототип.',
      status,
      visibility: 'school',
      starts_at: inMinutes(starts),
      ends_at: inMinutes(ends),
      ...columns,
    })
    .select('id, title')
    .single()
  if (error) throw error
  return data
}

/** The team takes part, whatever its size and the status of the hackathon. */
export async function addPlace(hackathon: Id, team: TestTeam) {
  const place = await service
    .from('hackathon_teams')
    .insert({ hackathon_id: hackathon.id, team_id: team.id, registered_by: team.owner.id })
  if (place.error) throw place.error
  const { error } = await service.from('teams').update({ hackathon_id: hackathon.id }).eq('id', team.id)
  if (error) throw error
}

/** The team in its hackathon, with what it has handed in; null when it is not registered. */
export async function placeOf(team: Id) {
  const { data, error } = await service
    .from('hackathon_teams')
    .select('hackathon_id, registered_by, submission_work_id, submitted_at')
    .eq('team_id', team.id)
    .maybeSingle()
  if (error) throw error
  return data
}

// Works ------------------------------------------------------------------------------------------------------

/** A draft for the school. With `team_id` it belongs to that team, and everybody in it can open and change it. */
export async function createDraft(
  author: Id,
  columns: Omit<Partial<Tables['works']['Insert']>, 'school_id' | 'author_id'> = {},
): Promise<Id & { title: string }> {
  const { data, error } = await service
    .from('works')
    .insert({
      type: 'project',
      school_id: BINOM,
      author_id: author.id,
      author_display: 'pseudonym',
      title: `Черновик ${uniqueWord()}`,
      body: 'Датчик показывает влажность почвы в школьной теплице.',
      ...columns,
    })
    .select('id, title')
    .single()
  if (error) throw error
  return data
}

/** The work that a team has handed in, or is about to; fails when there is more than one for the hackathon. */
export async function materialsOf(team: Id, hackathon: Id) {
  const { data, error } = await service
    .from('works')
    .select('id, title, body, links, status, visibility, work_files(file_name)')
    .eq('team_id', team.id)
    .eq('hackathon_id', hackathon.id)
    .maybeSingle()
  if (error) throw error
  return data
}

// The network ------------------------------------------------------------------------------------------------

/**
 * The next server action is carried out, and its answer gets lost on the way. Needs `serviceWorkers: 'block'`: in WebKit
 * `page.route` sees nothing of a page that a worker controls.
 */
export async function loseNextAnswer(page: Page) {
  let lost = false
  await page.route('**/*', async (route) => {
    if (lost || route.request().method() !== 'POST' || !route.request().headers()['next-action'])
      return route.fallback()
    lost = true
    await route.fetch()
    await route.abort('connectionreset')
  })
}

// Clean-up ---------------------------------------------------------------------------------------------------

const BUCKET = 'work-files'

/** Everything that the people of the running test have made, also in the browser: `test.afterEach(dropTeams)`. */
export async function dropTeams() {
  const ids = people.splice(0)
  if (organiserOfWorker) ids.push((await organiserOfWorker).id)
  if (ids.length === 0) return

  const { data: works, error: noWorks } = await service.from('works').select('id').in('author_id', ids)
  if (noWorks) throw noWorks
  for (const { id } of works) {
    // The bucket itself: a file whose row was never written is there as well
    const { data: files, error } = await service.storage.from(BUCKET).list(id)
    if (error) throw error
    if (files.length === 0) continue
    const removed = await service.storage.from(BUCKET).remove(files.map(({ name }) => `${id}/${name}`))
    if (removed.error) throw removed.error
  }
  const { data: hackathons, error: noHackathons } = await service.from('hackathons').select('id').in('created_by', ids)
  if (noHackathons) throw noHackathons

  // Who else has been told: an opened registration goes to every student of the school, and materials that a team has sent
  // to its deputy head, the seeded ones too
  const links = [...hackathons.map(({ id }) => `/hackathons/${id}`), ...works.map(({ id }) => `/teacher/reviews/${id}`)]
  const gone = [
    await service.from('works').delete().in('author_id', ids),
    await service.from('teams').delete().in('owner_id', ids),
    await service.from('hackathons').delete().in('created_by', ids),
    await service.from('notifications').delete().in('link', links),
  ]
  for (const { error } of gone) if (error) throw error
}
