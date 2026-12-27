// Fresh people for specs that change data (P2 §9.3), on the local stack only. Each test makes its own, so the specs run
// in every browser project and repeat without a database reset.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import type { Database } from '../../../src/lib/supabase/types'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error('e2e fixtures only run on the local Supabase')

const options = { auth: { persistSession: false, autoRefreshToken: false } }
export const service = createClient<Database>(url, process.env.SUPABASE_SECRET_KEY!, options)
export const BINOM = '00000000-0000-4000-a000-000000000001'
export const SCHOOL_CODE = 'BINOM1' // supabase/seed.sql

export type TestUser = { id: string; email: string; password: string }
export const newEmail = () => `e2e-${randomUUID()}@example.test`

/** A confirmed account that has not been through onboarding. */
export async function createConfirmedUser(): Promise<TestUser> {
  const email = newEmail()
  const password = `Pw-${randomUUID()}`
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  return { id: data.user.id, email, password }
}

export async function clientFor(user: Pick<TestUser, 'email' | 'password'>): Promise<SupabaseClient<Database>> {
  const client = createClient<Database>(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options)
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
  return client
}
/** A seeded account, e.g. `zavuch@binom.test`: its sign-in, and a database client that acts as it. */
export const account = (email: string) => ({ email, password: process.env.SEED_PASSWORD! })
export const seeded = (email: string) => clientFor(account(email))
/** Letters only, so it is a valid surname and finds exactly one person. */
export const surname = () =>
  `Тест${Array.from(randomUUID().replaceAll('-', ''), (c) => 'абвгдежзиклмнопр'[parseInt(c, 16)])
    .join('')
    .slice(0, 12)}`

/**
 * One after another. A teacher and their students share rows of `hours_ledger`: at the same moment one deletion would now and
 * then wait for the other, until Postgres ends it with a deadlock.
 */
export async function deleteUsers(ids: readonly string[]) {
  for (const id of ids) {
    const { error } = await service.auth.admin.deleteUser(id)
    if (error) throw error
  }
}

const person = { p_first_name: 'Айгерим', p_last_name: 'Тестова', p_accept_terms: true, p_privacy_version: '2026-12' }

/** Students nobody has confirmed. The deputy head sees the 50 who wait longest, so a few runs would fill the page. */
export const waiting: string[] = []
export async function dropWaiting() {
  const ids = waiting.splice(0)
  // An issued certificate keeps its owner in the database
  const { error } = await service.from('certificates').delete().in('recipient_id', ids)
  if (error) throw error
  await deleteUsers(ids)
}

export async function createStudent({ grade = 10, verified = true, lastName = 'Тестова' } = {}): Promise<TestUser> {
  const user = await createConfirmedUser()
  const { error } = await (
    await clientFor(user)
  ).rpc('complete_onboarding', {
    ...person,
    p_last_name: lastName,
    p_role: 'student',
    p_school_id: BINOM,
    p_grade: grade,
    p_join_code: verified ? SCHOOL_CODE : undefined,
  })
  if (error) throw error
  if (!verified) waiting.push(user.id)
  return user
}

export async function createTeacher(status: 'pending' | 'verified' | 'rejected' = 'pending', reason?: string) {
  const user = await createConfirmedUser()
  const { error } = await (
    await clientFor(user)
  ).rpc('complete_onboarding', { ...person, p_role: 'teacher', p_school_id: BINOM })
  if (error) throw error
  if (status !== 'pending') {
    const zavuch = await seeded('zavuch@binom.test')
    const decided = await zavuch.rpc('set_teacher_status', { p_user_id: user.id, p_status: status, p_reason: reason })
    if (decided.error) throw decided.error
  }
  return user
}

/** A one-use committee code, made the way the admin makes it. */
export async function createInvite(institution: string): Promise<string> {
  const admin = await seeded('admin@qadam.test')
  const { data, error } = await admin.rpc('create_committee_invite', { p_institution_name: institution })
  if (error) throw error
  return data
}
