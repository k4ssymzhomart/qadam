// Actions that are happening now, are over or have not begun, the students on their lists, their QR codes and the
// coordinators (P3 §9.4). Everything is made for one test, so the specs run in every project and repeat without a reset.
import type { Page, Request } from '@playwright/test'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import type { Database } from '../../../src/lib/supabase/types'
import { BINOM, clientFor, createConfirmedUser, SCHOOL_CODE, service, surname, waiting, type TestUser } from './users'

type Tables = Database['public']['Tables']
type SignupStatus = Database['public']['Enums']['signup_status']

const MINUTE = 60_000
export const HOUR = 60
export const DAY = 24 * HOUR
export const inMinutes = (minutes: number) => new Date(Date.now() + minutes * MINUTE).toISOString()

/** A student whose names are found once in the school, with a client that acts as them. */
export type Participant = TestUser & {
  /** «Имя Фамилия», what the staff of the school reads */
  legalName: string
  lastName: string
  /** «Имя Ф.», what a coordinator and the student read */
  displayName: string
  client: SupabaseClient<Database>
}

export async function createParticipant({ grade = 9, verified = true } = {}): Promise<Participant> {
  const letters = () => surname().slice(4)
  const firstName = `Имя${letters()}`
  const lastName = `Тест${letters()}`
  const user = await createConfirmedUser()
  if (!verified) waiting.push(user.id)
  const client = await clientFor(user)
  const { data, error } = await client.rpc('complete_onboarding', {
    p_role: 'student',
    p_first_name: firstName,
    p_last_name: lastName,
    p_school_id: BINOM,
    p_grade: grade,
    p_join_code: verified ? SCHOOL_CODE : undefined,
    p_accept_terms: true,
    p_privacy_version: '2026-12',
  })
  if (error) throw error
  return { ...user, client, lastName, legalName: `${firstName} ${lastName}`, displayName: data.display_name }
}

/** `qadam:p:…`, asked for by the student, as `/me/qr` does. */
export async function tokenOf({ client }: Participant): Promise<string> {
  const { data, error } = await client.rpc('get_my_participant_token')
  if (error) throw error
  return data
}

export type Action = { id: string; title: string }
type ActionOptions = Partial<Tables['initiatives']['Insert']> & {
  /** In minutes from now; by default it began half an hour ago and goes on for an hour */
  from?: number
  to?: number
}

/**
 * A published action of this teacher. Written past the RPC: that one tells the whole school about it, seeded students
 * included, and nobody can sign up for an action that has begun.
 */
export async function createAction(
  teacher: Pick<TestUser, 'id'>,
  { from = -30, to = HOUR, ...values }: ActionOptions = {},
): Promise<Action> {
  const title = `Акция ${randomUUID().slice(0, 8)}`
  const { data, error } = await service
    .from('initiatives')
    .insert({
      school_id: BINOM,
      created_by: teacher.id,
      approved_by: teacher.id,
      approved_at: new Date().toISOString(),
      curator_label: 'Айгерим',
      status: 'published',
      title,
      location: 'Школьный двор',
      starts_at: inMinutes(from),
      ends_at: inMinutes(to),
      hours_awarded: 3,
      capacity: 10,
      ...values,
    })
    .select('id, title')
    .single()
  if (error) throw error
  return data
}

/** Puts the students on the list, in this order. `attended` = already marked by hand. Answers their signup ids. */
export async function signUp(
  action: Action,
  students: readonly Participant[],
  status: Extract<SignupStatus, 'registered' | 'waitlisted' | 'attended'> = 'registered',
): Promise<string[]> {
  const ids: string[] = []
  for (const [i, student] of students.entries()) {
    const { data, error } = await service
      .from('initiative_signups')
      .insert({
        initiative_id: action.id,
        user_id: student.id,
        status,
        registered_at: inMinutes(-3 * DAY + i),
        ...(status === 'attended' && { attended_at: new Date().toISOString(), attendance_method: 'manual' }),
      })
      .select('id')
      .single()
    if (error) throw error
    ids.push(data.id)
  }
  return ids
}

/** What the database knows about this student at this action; `null` when they are not on the list. */
export async function signupOf(action: Action, student: Pick<TestUser, 'id'>) {
  const { data, error } = await service
    .from('initiative_signups')
    .select('id, status, attendance_method, attendance_marked_by, attended_at, confirmed_at, hours')
    .eq('initiative_id', action.id)
    .eq('user_id', student.id)
    .maybeSingle()
  if (error) throw error
  return data
}

/** «Назначить координатора» for one action, until `expires` minutes from now; a second call moves the end. */
export async function grantCoordinator(
  curator: SupabaseClient<Database>,
  action: Action,
  student: Pick<TestUser, 'id'>,
  expires = DAY,
) {
  const { error } = await curator.rpc('grant_coordinator', {
    p_user_id: student.id,
    p_scope: 'initiative',
    p_scope_id: action.id,
    p_expires_at: inMinutes(expires),
  })
  if (error) throw error
}

/** The calls of `mark_attendance` that the page makes from now on. */
export function watchMarks(page: Page): Request[] {
  const calls: Request[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/rpc/mark_attendance')) calls.push(request)
  })
  return calls
}
/** What was asked about in each call: a code or a student. */
export const askedFor = (calls: readonly Request[]) =>
  calls.map((call) => {
    const { p_participant_token: token, p_user_id: id } = call.postDataJSON() as Record<string, string | undefined>
    return token ?? id
  })

/** Holds a code in front of the mounted scanner (NEXT_PUBLIC_E2E=1 builds). */
export async function scan(page: Page, text: string) {
  await page.waitForFunction(() => typeof window.__qadamScan === 'function')
  await page.evaluate((code) => window.__qadamScan!(code), text)
}

/** «10:02» in Almaty, or a minute later when the mark fell on the end of one. */
export function clockTimes(iso: string): RegExp {
  const at = (ms: number) => new Date(ms + 5 * HOUR * MINUTE).toISOString().slice(11, 16)
  return new RegExp(`(${at(Date.parse(iso))}|${at(Date.parse(iso) + 5000)})$`)
}
