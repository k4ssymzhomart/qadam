// Works that wait for a teacher, what is decided about them and what follows (P5 §9.3), on the local stack only. The school
// and its people come from `moderation.ts`, which clears everything away again. A work is written past the RPCs, so nobody
// has heard of it and it may have waited for days; what anybody does with it later goes through the real RPC, as that person.
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import type { Database } from '../../../src/lib/supabase/types'
import { addSignup, createAction, type TestAction } from './actions'
import { addTeam, join, type Member } from './moderation'
import { clientFor, service } from './users'
import { createWork } from './works'

type Tables = Database['public']['Tables']

const HOUR = 3_600_000
const DAY = 24 * HOUR
async function must<T>(answer: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await answer
  if (error) throw error
  return data
}

// Days and names as the pages write them -----------------------------------------------------------------------------

const daysFromNow = (days: number) => new Date(Date.now() + days * DAY)
const almaty = (locale: string, options: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: 'Asia/Almaty' })

/** «2026-12-27», as a date field holds it: today in Almaty, or so many days from it */
export const day = (days = 0) => almaty('en-CA').format(daysFromNow(days))
/** «27 дек.» */
export const shortDay = (days = 0) => almaty('ru', { day: 'numeric', month: 'short' }).format(daysFromNow(days))
/** «27 дек. 2026 г.» */
export const longDay = (days = 0) =>
  almaty('ru', { day: 'numeric', month: 'short', year: 'numeric' }).format(daysFromNow(days))
/** «Фамилия Имя», what only the staff of the school reads */
export const legalName = ({ firstName, lastName }: Member) => `${lastName} ${firstName}`

// Works that wait ----------------------------------------------------------------------------------------------------

type Derived =
  'school_id' | 'author_id' | 'reviewer_id' | 'team_id' | 'status' | 'submitted_at' | 'created_at' | 'title'
type SentOptions = Omit<Partial<Tables['works']['Insert']>, Derived | 'body' | 'summary'> & {
  /** For so many days; it was sent just now by default */
  waits?: number
  /** Whom the student has chosen to review it */
  asked?: Member
  /** Makes a team of the author and these people */
  mates?: readonly Member[]
  files?: string[]
  description?: string
}
export type SentWork = { id: string; title: string; author: Member; team: string | null }

/** A project of this student, or of a team, which waits for the teachers of their school. */
export async function addSent(
  author: Member,
  { waits = 0, asked, mates, files, description, ...columns }: SentOptions = {},
): Promise<SentWork> {
  // As a draft it is nobody's business yet: it becomes one of this school together with its sending. The author stands in
  // for the teacher, or a new one would join the seeded school
  const { id, title } = await createWork({ ...columns, author, teacher: author, files, description })
  const team = mates && (await addTeam(author))
  if (team) {
    const members = mates.map((mate) => ({ team_id: team.id, user_id: mate.id, role_title: 'developer' }))
    await must(service.from('team_members').insert(members)) // the lead has joined with the team
  }
  const sentAt = daysFromNow(-waits).toISOString()
  const sent = {
    school_id: author.school,
    status: 'submitted' as const,
    created_at: sentAt,
    submitted_at: sentAt,
    reviewer_id: asked?.id ?? null,
    team_id: team?.id ?? null,
  }
  await must(service.from('works').update(sent).eq('id', id))
  return { id, title, author, team: team?.title ?? null }
}

type Work = Pick<SentWork, 'id'>

// Decisions ----------------------------------------------------------------------------------------------------------

type Accepted = { mark?: number; comment?: string; /** `YYYY-MM-DD` */ defendedOn?: string }

/** «Принять работу» of this teacher, who sits somewhere else */
export async function accept(teacher: Member, { id }: Work, { mark = 5, comment, defendedOn }: Accepted = {}) {
  const decision = {
    p_work_id: id,
    p_decision: 'reviewed' as const,
    p_grade: mark,
    p_comment: comment,
    p_defended: defendedOn !== undefined,
    p_defended_on: defendedOn,
  }
  await must((await clientFor(teacher)).rpc('review_work', decision))
}

/** «На доработку», or «Вернуть на доработку» once it was accepted */
export async function sendBack(teacher: Member, { id }: Work, comment: string) {
  const decision = { p_work_id: id, p_decision: 'needs_revision' as const, p_comment: comment }
  await must((await clientFor(teacher)).rpc('review_work', decision))
}

/** «Отозвать»: it is a draft of its author again */
export async function takeBack({ id, author }: SentWork) {
  await must((await clientFor(author)).rpc('withdraw_work', { p_work_id: id }))
}

/** The author sends it, with other words when there are any. */
export async function sendAgain({ id, author }: SentWork, description?: string) {
  const student = await clientFor(author)
  if (description) {
    const words = { body: description, summary: description.slice(0, 280) }
    await must(student.from('works').update(words).eq('id', id))
  }
  await must(student.rpc('submit_work', { p_work_id: id }))
}

/** What the teachers have decided about the work, the oldest first */
export const decisionsOn = ({ id }: Work) =>
  must(
    service
      .from('work_reviews')
      .select('reviewer_id, decision, grade, comment, defended_at')
      .eq('work_id', id)
      .order('created_at'),
  )

/** How the work stands after them */
export const stateOf = ({ id }: Work) =>
  must(service.from('works').select('status, last_grade, defended_at, revision_count').eq('id', id).single())

/** The certificates that a defence of the work has brought: whose, and for which day */
export async function defencesOf({ id }: Work) {
  const certificates = await must(
    service.from('certificates').select('recipient_id, kind, status, snapshot').eq('work_id', id),
  )
  return certificates.map(({ recipient_id, kind, status, snapshot }) => ({
    of: recipient_id,
    kind,
    status,
    day: (snapshot as { defended_on?: string }).defended_on,
  }))
}

// Lists and students -------------------------------------------------------------------------------------------------

/** An action of this teacher that was over so many days ago; these students were there, and nobody has confirmed it. */
export async function addEnded(teacher: Member, present: readonly Member[], daysAgo = 1): Promise<TestAction> {
  const hours = 3
  const action = await createAction({
    school_id: teacher.school,
    teacher,
    startsIn: -24 * daysAgo - hours,
    hours,
  })
  await Promise.all(present.map((student) => addSignup(action, student, 'attended')))
  return action
}

/** A student whom the school has not answered for so many days */
export async function addNewcomer(school: string, { waits = 0, grade = 9 } = {}): Promise<Member> {
  const student = await join(school, { waits: true, grade })
  await must(
    service
      .from('profiles')
      .update({ created_at: daysFromNow(-waits).toISOString() })
      .eq('id', student.id),
  )
  return student
}

/** How many certificates the confirmed list has brought */
export async function certificatesFor({ id }: Pick<TestAction, 'id'>): Promise<number> {
  const { count, error } = await service
    .from('certificates')
    .select('id', { count: 'exact', head: true })
    .eq('initiative_id', id)
  if (error) throw error
  return count!
}

/** What the school has answered to a student who waits for it */
export async function membershipOf({ id }: Pick<Member, 'id'>) {
  const { school_verified_at, school_verified_via, profile_private } = await must(
    service
      .from('profiles')
      .select(
        'school_verified_at, school_verified_via, profile_private!profile_private_user_id_fkey(membership_declined_at)',
      )
      .eq('id', id)
      .single(),
  )
  return {
    confirmed: school_verified_at !== null,
    by: school_verified_via,
    declined: profile_private?.membership_declined_at != null,
  }
}
