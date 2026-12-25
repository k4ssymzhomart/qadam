// Fresh volunteer actions for specs that change data (P3 §9.4), on the local stack only. The service client is not
// `authenticated`, so `initiatives_before_write` takes the row as it is and nobody gets N-07: an action can start in any
// state and at any time. The rules of a later change (transitions, places, N-04) hold for it like for everybody.
import { randomUUID } from 'node:crypto'
import type { Database } from '../../../src/lib/supabase/types'
import { BINOM, clientFor, createTeacher, service, type TestUser } from './users'

type Tables = Database['public']['Tables']
type SignupStatus = Database['public']['Enums']['signup_status']

export type TestAction = Pick<Tables['initiatives']['Row'], 'id' | 'title' | 'ends_at'> & {
  /** Its curator: created it, or gets the proposal of a student */
  teacher: TestUser
}

const HOUR = 3_600_000
const MINUTE = 60_000
/** Whole minutes, as the form saves them: an edit of the title alone must not look like a new time. */
const inHours = (hours: number) => new Date(Math.floor((Date.now() + hours * HOUR) / MINUTE) * MINUTE)

/** One word of letters nobody else has: the feed fills up, and the search finds a card by it. */
export const uniqueWord = () =>
  Array.from(randomUUID().replaceAll('-', '').slice(0, 9), (c) => 'абвгдежзиклмнопр'[parseInt(c, 16)]).join('')

let curatorOfWorker: Promise<TestUser> | undefined
/** One verified teacher per worker, for the actions of tests that do not sign in as their teacher. */
const anyTeacher = () => (curatorOfWorker ??= createTeacher('verified'))

/** Follow from the options below */
type Derived = 'starts_at' | 'ends_at' | 'hours_awarded' | 'created_by' | 'proposed_by_student' | 'preferred_curator_id'
type ActionOptions = Omit<Partial<Tables['initiatives']['Insert']>, Derived> & {
  /** Hours from now; negative for an action that has begun. Three days by default. */
  startsIn?: number
  /** Length in hours; what a participant gets as well */
  hours?: number
  teacher?: TestUser
  /** The student who proposed it; the teacher is then the preferred curator, and the curator once it is published */
  proposedBy?: TestUser
}

/** `createAction()`: published, open to all grades, 30 places, in three days. */
export async function createAction({
  startsIn = 72,
  hours = 3,
  teacher,
  proposedBy,
  ...columns
}: ActionOptions = {}): Promise<TestAction> {
  const curator = teacher ?? (await anyTeacher())
  const { data: profile, error: unread } = await service
    .from('profiles')
    .select('display_name')
    .eq('id', curator.id)
    .single()
  if (unread) throw unread
  const start = inHours(startsIn)
  const status = columns.status ?? 'published'
  const approved = status !== 'draft' && status !== 'pending_approval'
  const online = columns.format === 'online'
  const { data, error } = await service
    .from('initiatives')
    .insert({
      school_id: BINOM,
      title: `Акция ${uniqueWord()}`,
      summary: 'Помогаем школе вместе.',
      description: 'Помогаем школе вместе. Возьми перчатки и воду.',
      category: 'helping',
      format: 'offline',
      location: online ? null : 'Спортзал',
      online_url: online ? 'https://meet.example.test/room' : null,
      capacity: 30,
      ...columns,
      status,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + hours * HOUR).toISOString(),
      // As the approving teacher sets them: a proposal has none
      hours_awarded: approved || !proposedBy ? hours : 0,
      created_by: proposedBy?.id ?? curator.id,
      proposed_by_student: Boolean(proposedBy),
      preferred_curator_id: proposedBy ? curator.id : null,
      ...(approved && {
        approved_by: curator.id,
        approved_at: new Date().toISOString(),
        curator_label: profile.display_name,
      }),
    })
    .select('id, title, ends_at')
    .single()
  if (error) throw error
  return { ...data, teacher: curator }
}

/** Puts a student on the list in any state, whatever the time and without a notification. Returns the signup's id. */
export async function addSignup(
  action: TestAction,
  student: TestUser,
  status: SignupStatus = 'registered',
): Promise<string> {
  const { data, error } = await service
    .from('initiative_signups')
    .insert({
      initiative_id: action.id,
      user_id: student.id,
      status,
      ...(status === 'attended' && {
        attended_at: new Date().toISOString(),
        attendance_method: 'manual',
        attendance_marked_by: action.teacher.id,
      }),
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

/** The curator confirms the list of an action that is over: hours, certificates and N-08, by the real RPC. */
export async function confirmList(action: TestAction) {
  const curator = await clientFor(action.teacher)
  const { error } = await curator.rpc('confirm_attendance', { p_initiative_id: action.id })
  if (error) throw error
}

/** The curator makes a student the coordinator of the action (ROLE5), until the day after it. */
export async function makeCoordinator(action: TestAction, student: TestUser) {
  const curator = await clientFor(action.teacher)
  const { error } = await curator.rpc('grant_coordinator', {
    p_user_id: student.id,
    p_scope: 'initiative',
    p_scope_id: action.id,
    p_expires_at: new Date(Date.parse(action.ends_at) + 24 * HOUR).toISOString(),
  })
  if (error) throw error
}

/** How a student stands in an action, or null without a signup; fails on a second one. */
export async function signupOf(action: Pick<TestAction, 'id'>, student: Pick<TestUser, 'id'>) {
  const { data, error } = await service
    .from('initiative_signups')
    .select('id, status, disputed_at, dispute_message')
    .eq('initiative_id', action.id)
    .eq('user_id', student.id)
    .maybeSingle()
  if (error) throw error
  return data
}

/** Takes an action out of the lists the whole school shares, for a test that would leave it waiting there. */
export async function dropAction(action: Pick<TestAction, 'id'>) {
  const { error } = await service.from('initiatives').update({ status: 'cancelled' }).eq('id', action.id)
  if (error) throw error
}
