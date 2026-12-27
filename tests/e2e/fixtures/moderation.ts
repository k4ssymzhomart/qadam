// A school of its own for what a deputy head decides and counts (P5 §9.3), on the local stack only. In BINOM the numbers
// move while other specs run, and every complaint reaches its seeded deputy head. This school is not active, because
// onboarding counts the active ones: its pages work all the same, only its name is told to nobody. The service client
// writes past the RPCs, so nobody hears of anything but what the test itself has caused.
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import type { Database } from '../../../src/lib/supabase/types'
import { createAction, uniqueWord } from './actions'
import { createConfirmedUser, service, type TestUser } from './users'
import { createWork, dropWorks } from './works'

type Tables = Database['public']['Tables']
type Insert<T extends keyof Tables> = Partial<Tables[T]['Insert']>

const DAY = 86_400_000
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY).toISOString()
async function must<T>(answer: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await answer
  if (error) throw error
  return data
}

// The school and its people ----------------------------------------------------------------------------------------

const schools: string[] = []

/** `const school = await createSchool()`, then `join(school)` for each of its people */
export async function createSchool(): Promise<string> {
  const slug = `t-${randomUUID().slice(0, 12)}`
  const school = { slug, name_ru: `Школа ${slug}`, is_active: false }
  const { id } = await must(service.from('schools').insert(school).select('id').single())
  schools.push(id)
  return id
}

type Role = 'student' | 'teacher' | 'school_admin'
export type Member = TestUser & {
  school: string
  role: Role
  /** Nobody else is called like this, so a page that has one of the words is about this person */
  firstName: string
  lastName: string
  pseudonym: string
}
type MemberOptions = {
  role?: Role
  grade?: number
  /** Still waits for the school: neither a verified student nor a verified teacher */
  waits?: boolean
}
const newName = () => uniqueWord().replace(/^./, (letter) => letter.toUpperCase())

/** Somebody who has finished onboarding; a confirmed student by default. */
export async function join(
  school: string,
  { role = 'student', grade = 9, waits = false }: MemberOptions = {},
): Promise<Member> {
  const user = await createConfirmedUser()
  const [firstName, lastName] = [newName(), newName()]
  const now = new Date().toISOString()
  // «Имя Ф.» of a student follows from these
  const { pseudonym } = await must(
    service
      .from('profile_private')
      .update({ first_name: firstName, last_name: lastName, terms_accepted_at: now, privacy_version: '2026-12' })
      .eq('user_id', user.id)
      .select('pseudonym')
      .single(),
  )
  const save = (columns: Tables['profiles']['Update']) =>
    must(service.from('profiles').update(columns).eq('id', user.id))
  const profile = { school_id: school, onboarded_at: now }
  if (role === 'student') {
    await save({ ...profile, grade, ...(!waits && { school_verified_at: now, school_verified_via: 'staff' }) })
  } else {
    await save({ ...profile, role: 'teacher', teacher_status: 'pending', display_name: firstName })
    if (!waits) await save({ role, teacher_status: 'verified' })
  }
  return { ...user, school, role, firstName, lastName, pseudonym: pseudonym! }
}

/** Who a complaint needs: its author, their teacher, somebody who reads the work, and the deputy head. */
export async function createPeople() {
  const school = await createSchool()
  const [author, reader, teacher, deputy] = await Promise.all([
    join(school),
    join(school),
    join(school, { role: 'teacher' }),
    join(school, { role: 'school_admin' }),
  ])
  return { school, author, reader, teacher, deputy }
}

// What can be reported ---------------------------------------------------------------------------------------------

export type Item = { type: 'work' | 'initiative' | 'team' | 'hackathon'; id: string; title: string }

/** A reviewed work, for everybody on the internet unless the test says otherwise. */
export async function addWork(author: Member, teacher: Member, columns: Insert<'works'> = {}): Promise<Item> {
  const { id, title } = await createWork({ status: 'reviewed', visibility: 'public', ...columns, author, teacher })
  await must(service.from('works').update({ school_id: author.school }).eq('id', id))
  return { type: 'work', id, title }
}

export async function addAction(teacher: Member): Promise<Item> {
  const { id, title } = await createAction({ school_id: teacher.school, teacher })
  return { type: 'initiative', id, title }
}

const newHackathon = (teacher: Member) => ({
  school_id: teacher.school,
  created_by: teacher.id,
  title: `Хакатон ${uniqueWord()}`,
  summary: 'Два дня решаем задачи города.',
  description: 'Соберите команду и покажите рабочий прототип.',
  status: 'registration_open' as const,
  visibility: 'school' as const,
  starts_at: daysFromNow(7),
  ends_at: daysFromNow(9),
})
export async function addHackathon(teacher: Member): Promise<Item> {
  const row = await must(service.from('hackathons').insert(newHackathon(teacher)).select('id, title').single())
  return { type: 'hackathon', ...row }
}

/** An open call of this student */
export async function addTeam(owner: Member): Promise<Item> {
  const team = { school_id: owner.school, owner_id: owner.id, name: `Команда ${uniqueWord()}` }
  const { id, name } = await must(service.from('teams').insert(team).select('id, name').single())
  return { type: 'team', id, title: name }
}

// Complaints -------------------------------------------------------------------------------------------------------

/** What the sheet of phase 4 sends, once or many times over. The deputy heads get their notices. */
export async function complain(reporter: Member, { type, id }: Item, reason: string, details?: string, times = 1) {
  const report = { reporter_id: reporter.id, target_type: type, target_id: id, reason, details: details ?? null }
  await must(service.from('reports').insert(Array.from({ length: times }, () => report)))
}

/** The complaints about this thing, the oldest first */
export const complaintsAbout = ({ type, id }: Item) =>
  must(
    service
      .from('reports')
      .select('reporter_id, school_id, reason, details, status, resolution_note, resolved_by')
      .eq('target_type', type)
      .eq('target_id', id)
      .order('created_at'),
  )

/** Who may see the work: `public_hold` keeps it off the showcase, `is_hidden` out of the school's list as well. */
export const standingOf = ({ id }: Item) =>
  must(service.from('works').select('public_hold, is_hidden, hidden_reason').eq('id', id).single())

/** The kinds of the notifications this person has, the oldest first */
export async function newsOf({ id }: Pick<TestUser, 'id'>): Promise<string[]> {
  const news = await must(service.from('notifications').select('kind').eq('user_id', id).order('created_at'))
  return news.map(({ kind }) => kind)
}

// Numbers ----------------------------------------------------------------------------------------------------------

const many = <T>(n: number, one: (i: number) => T) => Array.from({ length: n }, (_, i) => one(i))

/** Only the rows: a number does not ask what is in a work, nor who has reviewed it. */
export async function addWorks(author: Member, n: number, columns: (i: number) => Insert<'works'>) {
  const rows = many(n, (i) => ({
    type: 'project' as const,
    title: `Работа ${uniqueWord()}`,
    body: 'Датчик показывает влажность почвы в школьной теплице.',
    author_display: 'pseudonym' as const,
    ...columns(i),
    school_id: author.school,
    author_id: author.id,
  }))
  await must(service.from('works').insert(rows))
}

export async function addActions(by: Member, n: number, columns: Insert<'initiatives'>) {
  const rows = many(n, () => ({
    title: `Акция ${uniqueWord()}`,
    description: 'Помогаем школе вместе.',
    starts_at: daysFromNow(3),
    ends_at: daysFromNow(3.1),
    ...columns,
    school_id: by.school,
    created_by: by.id,
  }))
  await must(service.from('initiatives').insert(rows))
}

export async function addHackathons(teacher: Member, n: number, columns: Insert<'hackathons'> = {}) {
  await must(service.from('hackathons').insert(many(n, () => ({ ...newHackathon(teacher), ...columns }))))
}

/** Hours that a student has got already, without the action and the list behind them */
export async function addHours(student: Member, hours: number) {
  await must(service.from('hours_ledger').insert({ user_id: student.id, school_id: student.school, hours }))
}

/** These people have opened the app that many days ago. */
export async function addVisits(people: readonly Member[], daysAgo: number) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' }).format(Date.now() - daysAgo * DAY)
  const rows = people.map(({ id, role, school }) => ({ user_id: id, day, role, school_id: school }))
  await must(service.from('activity_days').insert(rows))
}

// Clean-up ---------------------------------------------------------------------------------------------------------

/** After each test: the schools it has made with everything in them, their people last. */
export async function dropSchools() {
  await dropWorks()
  for (const school of schools.splice(0)) {
    // An issued certificate keeps its owner in the database, and all of these keep the school
    for (const table of ['reports', 'certificates', 'works', 'teams', 'hackathons', 'initiatives'] as const)
      await must(service.from(table).delete().eq('school_id', school))
    const people = await must(service.from('profiles').select('id').eq('school_id', school))
    const gone = await Promise.all(people.map(({ id }) => service.auth.admin.deleteUser(id)))
    for (const { error } of gone) if (error) throw error
    await must(service.from('schools').delete().eq('id', school))
  }
}
