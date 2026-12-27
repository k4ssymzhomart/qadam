'use server'
// The star, the private note and the two calls of the search that a page cannot make by itself (P5 §5.6). Only a live seat
// gets an answer; RLS and `committee_search` ask for it once more.
import { getLocale } from 'next-intl/server'
import type { z } from 'zod'
import { formError } from '@/features/works/field-errors'
import type { Locale } from '@/i18n/locales'
import { requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { COMMITTEE_PAGE } from './filters'
import { countStudents, readStudents } from './queries'
import { countStudentsSchema, moreStudentsSchema, shortlistNoteSchema, shortlistSchema } from './schemas'
import type { StudentsPage } from './types'

type Star = Database['public']['Tables']['shortlists']['Insert']
type Refused = { ok: false; error: AppError }

const refuse = (key: string): Refused => ({ ok: false, error: { key } })
const failed = (scope: string, error: { code: string; message: string }): Refused => {
  console.error({ scope: `committee.${scope}`, code: error.code })
  return { ok: false, error: dbError(error) }
}

async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: { ok: false as const, error: formError(parsed.error) } }
  const viewer = await requireViewer()
  if (!viewer.isCommittee) return { stop: refuse('errors.forbidden') }
  return { v: parsed.data, viewer }
}

/**
 * «В шортлист» and back. It is told what the list shall hold, so a second tap, or one whose answer was lost, finds it done.
 *
 * Taking the star off takes the note with it, so the answer hands it over: with it the star can be put back as it was.
 *
 * It never calls `refresh()`: on the page of a student that would read the portfolio again, and the student would see one more
 * view for every star. The button and the list keep their own state.
 */
export async function toggleShortlist(input: unknown): Promise<ActionResult<{ on: boolean; note?: string }>> {
  const { stop, v, viewer } = await open(shortlistSchema, input)
  if (stop) return stop
  const shortlists = (await createClient()).from('shortlists')
  // Whose list it is comes from the trigger: the table does not take an owner from anybody.
  const star: Partial<Star> = { student_id: v.studentId, ...(v.note && { note: v.note }) }
  const { data, error } = v.on
    ? await shortlists.upsert(star as Star, { onConflict: 'owner_id,student_id', ignoreDuplicates: true })
    : await shortlists.delete().eq('owner_id', viewer.id).eq('student_id', v.studentId).select('note')
  // RLS takes only students who are open to committees: this one has closed the profile in the meantime.
  if (v.on && error?.code === '42501') return refuse('errors.student_not_found')
  if (error) return failed('shortlist', error)
  const note = data?.[0]?.note
  return { ok: true, data: { on: v.on, ...(note && { note }) } }
}

/** «Заметка» on /committee/shortlist. No `refresh()` here either: Back while it is saving may lead to the page of a student. */
export async function saveShortlistNote(input: unknown): Promise<ActionResult<{ note: string | null }>> {
  const { stop, v, viewer } = await open(shortlistNoteSchema, input)
  if (stop) return stop
  const { data, error } = await (
    await createClient()
  )
    .from('shortlists')
    .update({ note: v.note })
    .eq('owner_id', viewer.id)
    .eq('student_id', v.studentId)
    .select('id')
  if (error) return failed('note', error)
  // Whoever closes the profile leaves every list at once, and the note goes with them.
  if (data.length === 0) return refuse('errors.student_not_found')
  return { ok: true, data: { note: v.note } }
}

/**
 * «Показать ещё», with the page before once more: when somebody there has closed the profile, those behind move up into it, and
 * would never be shown. The list knows whom it has already.
 */
export async function loadMoreStudents(input: unknown): Promise<ActionResult<StudentsPage>> {
  const { stop, v } = await open(moreStudentsSchema, input)
  if (stop) return stop
  const again = Math.min(v.offset, COMMITTEE_PAGE)
  return { ok: true, data: await readStudents(v.query, v.offset, (await getLocale()) as Locale, again) }
}

/** «Показать {n}» for filters that are chosen in the sheet and not applied yet; `more` means «50+». */
export async function countCommitteeResults(input: unknown): Promise<ActionResult<{ n: number; more: boolean }>> {
  const { stop, v } = await open(countStudentsSchema, input)
  if (stop) return stop
  return { ok: true, data: await countStudents(v.query) }
}
