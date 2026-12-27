// Admissions officers, the students whom they find and the files that they take home (P5 §9.3), on the local stack only.
// The students belong to a school of their own (`moderation.ts`). An officer needs no invite here, so the admin's list of
// codes stays as it is. What a test expects of the audit log and of a shortlist it reads past the app.
import { create } from '@pdf-lib/fontkit'
import type { Page } from '@playwright/test'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { randomInt, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from 'pdf-lib'
import type { Database } from '../../../src/lib/supabase/types'
import { uniqueWord } from './actions'
import { addHours, dropSchools, join, type Member } from './moderation'
import { clientFor, createConfirmedUser, seeded, service, type TestUser } from './users'
import { createWork } from './works'

type Tables = Database['public']['Tables']

async function must<T>(answer: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await answer
  if (error) throw error
  return data
}

// Both sides -------------------------------------------------------------------------------------------------------

export type Officer = TestUser & {
  /** Nobody else comes from there */
  institution: string
}
const officers: string[] = []

/** Somebody from the admissions office of a university, with a live seat */
export async function createOfficer(institution = `Вуз ${uniqueWord()}`): Promise<Officer> {
  const user = await createConfirmedUser()
  officers.push(user.id)
  const now = new Date().toISOString()
  const names = { first_name: 'Айгерим', last_name: 'Тестова', terms_accepted_at: now, privacy_version: '2026-12' }
  await must(service.from('profile_private').update(names).eq('user_id', user.id))
  const profile = { role: 'committee' as const, display_name: 'Айгерим Тестова', onboarded_at: now }
  await must(service.from('profiles').update(profile).eq('id', user.id))
  await must(service.from('committee_members').insert({ user_id: user.id, institution_name: institution }))
  return { ...user, institution }
}

type ApplicantOptions = Pick<Tables['profiles']['Update'], 'skills' | 'interests' | 'bio'> & {
  grade?: number
  /** Something the school has confirmed: a student without it is not found */
  hours?: number
  /** Whether committees may see the profile */
  open?: boolean
}
/** A confirmed student of this school; open to committees, with an hour of help, unless the test says otherwise. */
export async function createApplicant(
  school: string,
  { grade = 10, hours = 1, open = true, ...columns }: ApplicantOptions = {},
): Promise<Member> {
  const student = await join(school, { grade })
  await must(
    service
      .from('profiles')
      .update({ ...columns, committee_visible: open })
      .eq('id', student.id),
  )
  if (hours > 0) await addHours(student, hours)
  return student
}

/** «Имя Ф.», what a list says */
export const shortName = ({ firstName, lastName }: Member) => `${firstName} ${lastName.charAt(0)}.`
/** «Фамилия Имя», what the portfolio and the files say */
export const legalName = ({ firstName, lastName }: Member) => `${lastName} ${firstName}`

/** A phone number and a parent, in the words that nobody but the school may read; the address of the mail is one more. */
export async function addContacts(student: Member): Promise<string[]> {
  const phone = `+7701${randomInt(1_000_000, 9_999_999)}`
  const [guardian_name, guardian_contact] = [`Родитель ${uniqueWord()}`, `@${randomUUID().slice(0, 12)}`]
  const contacts = { phone, guardian_name, guardian_contact }
  await must(service.from('profile_private').update(contacts).eq('user_id', student.id))
  return [phone.slice(1), guardian_name, guardian_contact.slice(1), student.email.split('@')[0]!]
}

type CertificateOptions = Partial<Omit<Tables['certificates']['Insert'], 'code' | 'recipient_id' | 'school_id'>>
export type Certificate = { code: string; title: string }
/** An award that is valid, by default */
export async function addCertificate(student: Member, columns: CertificateOptions = {}): Promise<Certificate> {
  const letters = randomUUID().toUpperCase()
  const row = {
    code: `QDM-${letters.slice(0, 4)}-${letters.slice(4, 8)}`,
    title: `Награда ${uniqueWord()}`,
    kind: 'award' as const,
    ...columns,
    ...(columns.status === 'revoked' && { revoked_at: new Date().toISOString() }),
    recipient_id: student.id,
    recipient_name: `${student.firstName} ${student.lastName}`,
    school_id: student.school,
  }
  return must(service.from('certificates').insert(row).select('code, title').single())
}

/** A work that the teacher has reviewed, for the school; with files and a comment when the test needs them (`works.ts`). */
export async function addReviewed(author: Member, teacher: Member, options: Parameters<typeof createWork>[0] = {}) {
  const work = await createWork({ status: 'reviewed', ...options, author, teacher })
  await must(service.from('works').update({ school_id: author.school }).eq('id', work.id))
  return work
}

/** Makes it the work of a team: its author and these students */
export async function shareWork(work: { id: string }, owner: Member, others: readonly Member[]) {
  const team = { school_id: owner.school, owner_id: owner.id, name: `Команда ${uniqueWord()}`, is_recruiting: false }
  const { id } = await must(service.from('teams').insert(team).select('id').single())
  // The lead has joined with the team
  const members = others.map((other) => ({ team_id: id, user_id: other.id, role_title: 'developer' }))
  await must(service.from('team_members').insert(members))
  await must(service.from('works').update({ team_id: id }).eq('id', work.id))
}

/** «Школа t-…», as a Russian page writes it */
export const schoolNameOf = async (school: string) =>
  (await must(service.from('schools').select('name_ru').eq('id', school).single())).name_ru

/** The students of this school may open the profile without the consent of a parent. */
export const trustStudents = (school: string) =>
  must(service.from('schools').update({ require_guardian_consent: false }).eq('id', school))

/** What the student has decided about committees; to close the profile takes it off every list, as in the app. */
export async function setOpen({ id }: Pick<Member, 'id'>, open: boolean) {
  await must(service.from('profiles').update({ committee_visible: open }).eq('id', id))
}
export const isOpen = async ({ id }: Pick<Member, 'id'>) =>
  (await must(service.from('profiles').select('committee_visible').eq('id', id).single())).committee_visible

// What an officer has done -----------------------------------------------------------------------------------------

/** How many views of this student stand in the audit log, by this officer: the student reads each of them. */
export async function viewsOf({ id }: Pick<Member, 'id'>, by: Pick<Officer, 'id'>): Promise<number> {
  const seen = { action: 'committee.view_student', target_table: 'profiles', target_id: id, actor_id: by.id }
  return (await must(service.from('audit_log').select('id').match(seen))).length
}

/** The shortlist of this officer, the latest star first */
export const starsOf = ({ id }: Pick<Officer, 'id'>) =>
  must(
    service
      .from('shortlists')
      .select('student_id, note')
      .eq('owner_id', id)
      .order('created_at', { ascending: false })
      .order('id'),
  )

/** Stars that were given before, the last one first in the list; for tests that begin at the list */
export async function star(
  { id }: Officer,
  students: readonly Pick<Member, 'id'>[],
  notes: readonly (string | null)[] = [],
) {
  const rows = students.map((student, i) => ({
    owner_id: id,
    student_id: student.id,
    note: notes[i] ?? null,
    created_at: new Date(Date.now() + i * 1000).toISOString(),
  }))
  await must(service.from('shortlists').insert(rows))
}

/** What the statistics have noted about committees since then, whoever it was: they hold no person. */
export const statisticsSince = (moment: Date) =>
  must(
    service
      .from('analytics_events')
      .select('event, props')
      .eq('role', 'committee')
      .gte('created_at', moment.toISOString()),
  )

/** The hour allows 300 portfolios (P5 §8): opens this one until only so many are left. */
export async function useUpTheHour(officer: Officer, student: Member, left = 0) {
  const client = await clientFor(officer)
  const open = () => client.rpc('committee_student_detail', { p_student_id: student.id })
  for (let n = 300 - left; n > 0; n -= 25) {
    const answers = await Promise.all(Array.from({ length: Math.min(n, 25) }, open))
    for (const { error } of answers) if (error && error.code !== 'PT429') throw error
  }
}

/** The admin closes the seat, as in /admin/invites. The shortlist goes with it. */
export async function closeSeat({ id }: Officer) {
  const { error } = await (await seeded('admin@qadam.test')).rpc('revoke_committee_member', { p_user_id: id })
  if (error) throw error
}

/** When the session of this browser ends, in seconds, and the cookies that hold it: a long one is cut into pieces. */
async function readSession(page: Page) {
  const cookies = (await page.context().cookies())
    .filter(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name))
    .sort((a, b) => a.name.localeCompare(b.name))
  const written = cookies.map(({ value }) => value).join('')
  const session = JSON.parse(Buffer.from(written.replace(/^base64-/, ''), 'base64url').toString('utf8'))
  return { cookies, session: session as { expires_at: number } }
}

/** What a break of some hours leaves behind: a session that has run out. The answer says whether a request has renewed it. */
export async function takeBreak(page: Page) {
  const { cookies, session } = await readSession(page)
  // As many digits as before, so every piece keeps its length
  const over = { ...session, expires_at: session.expires_at - 10_000 }
  const value = `base64-${Buffer.from(JSON.stringify(over)).toString('base64url')}`
  let from = 0
  await page.context().addCookies(
    cookies.map((cookie) => {
      const piece = value.slice(from, (from += cookie.value.length))
      return { ...cookie, value: piece }
    }),
  )
  return async () => (await readSession(page)).session.expires_at > over.expires_at
}

// What an officer takes home ---------------------------------------------------------------------------------------

/** The file that the browser keeps after this tap */
export async function kept(page: Page, tap: () => Promise<void>) {
  const download = page.waitForEvent('download')
  await tap()
  const file = await download
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) }
}

type Cut = { layout: (text: string) => { glyphs: { id: number }[] } }
let cuts: Cut[] | undefined
/** The three fonts of our PDF files */
const cutsOfInter = () =>
  (cuts ??= ['Regular', 'SemiBold', 'Bold'].map((cut) => {
    const file = path.join(__dirname, `../../../assets/fonts/Inter-${cut}.pdf.ttf`)
    return create(new Uint8Array(readFileSync(file))) as unknown as Cut
  }))
const glyph = ({ id }: { id: number }) => id.toString(16).toUpperCase().padStart(4, '0')

/** A PDF holds glyphs and no letters, so its words are looked for as the glyphs of our fonts. */
export async function readPdf(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes)
  const pages = doc.getPages().map(({ node }) => {
    const contents = node.Contents()
    const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => doc.context.lookup(ref)) : [contents]
    const content = streams.map((one) =>
      one instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(one).decode()).toString('latin1') : '',
    )
    return [...content.join('\n').matchAll(/<([\dA-F]+)> Tj/g)].map(([, line]) => line!)
  })
  return {
    pages: pages.length,
    /** What a program shows about the file: its title and the like */
    about: [doc.getTitle(), doc.getAuthor(), doc.getSubject(), doc.getKeywords()].filter(Boolean).join(' '),
    /** The pages, from 1 on, where one line holds these words */
    pagesWith: (words: string): number[] => {
      const forms = cutsOfInter().map((cut) => cut.layout(words).glyphs.map(glyph).join(''))
      return pages.flatMap((lines, i) =>
        lines.some((line) => forms.some((form) => line.includes(form))) ? [i + 1] : [],
      )
    },
  }
}

// Clean-up ---------------------------------------------------------------------------------------------------------

/** After each test: the officers with their lists and the views they have left, then the schools with everybody in them. */
export async function dropCommittee() {
  const ids = officers.splice(0)
  if (ids.length > 0) {
    await must(service.from('audit_log').delete().in('actor_id', ids))
    for (const { error } of await Promise.all(ids.map((id) => service.auth.admin.deleteUser(id))))
      if (error) throw error
  }
  await dropSchools()
}
