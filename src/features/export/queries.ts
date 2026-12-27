// What the export routes read (P5 §5.7), always with the session of the person who asks. The names of the columns are the
// whole list of what can reach a file: no contact, no mark and no id is asked for.
import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { check } from './http'
import { readStudent, type ExportedStudent, type Participant } from './model'

// Students, for committees -------------------------------------------------------------------------------------

/**
 * The audited way to a portfolio: every call is a view that the student reads about, and 300 an hour are allowed.
 * null: there is no such student, or not for committees.
 */
export async function getExportedStudent(id: string): Promise<ExportedStudent | null> {
  const { data, error } = await (await createClient()).rpc('committee_student_detail', { p_student_id: id })
  if (error?.message === 'student_not_found') return null
  check('student', error)
  return readStudent(data)
}

/**
 * The first 50 of my list, in the order of its page, each a view as above. They come in one piece: when the hour allows only
 * some of them, there is no file, and nobody reads about a view.
 */
export async function getExportedShortlist(): Promise<{ student: ExportedStudent; note: string | null }[]> {
  const { data, error } = await (await createClient()).rpc('committee_shortlist_detail')
  check('shortlist', error)
  return data!.map(({ student, note }) => ({ student: readStudent(student), note }))
}

// The people of an action, for its curator ----------------------------------------------------------------------

export type ExportedAction = {
  schoolId: string
  /** Its curators: who created it and who approved it */
  curators: (string | null)[]
  hours: number
}
export async function getExportedAction(id: string): Promise<ExportedAction | null> {
  const { data, error } = await (
    await createClient()
  )
    .from('initiatives')
    .select('school_id, created_by, approved_by, hours_awarded')
    .eq('id', id)
    .maybeSingle()
  check('action', error)
  return data && { schoolId: data.school_id, curators: [data.created_by, data.approved_by], hours: data.hours_awarded }
}

const PEOPLE_MAX = 5000
/** What PostgREST returns at most in one answer (`max_rows`) */
const PAGE = 1000
type Page<T> = PromiseLike<{ data: T[] | null; error: { code: string; message: string } | null }>

async function readPages<T>(read: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = []
  while (rows.length < PEOPLE_MAX) {
    const { data, error } = await read(rows.length, rows.length + PAGE - 1)
    check('participants', error)
    rows.push(...data!)
    if (data!.length < PAGE) break
  }
  return rows
}

/**
 * Everybody who has not left the list, in the order they have joined it. Only for curators: RLS also shows the sign-ups to
 * students who scan at the door, so the route asks first.
 */
export async function getParticipants(id: string, { hours: hoursOfAction }: ExportedAction): Promise<Participant[]> {
  const supabase = await createClient()
  const [signups, details] = await Promise.all([
    readPages((from, to) =>
      supabase
        .from('initiative_signups')
        .select(
          `id, status, attended_at, attendance_method, confirmed_at,
           profiles!initiative_signups_user_id_fkey(
             display_name, grade, profile_private!profile_private_user_id_fkey(full_name))`,
        )
        .eq('initiative_id', id)
        .neq('status', 'cancelled')
        .order('registered_at')
        .order('id')
        .range(from, to),
    ),
    // The table does not give the hours of a person out; curators get them here.
    readPages((from, to) =>
      supabase
        .rpc('signup_details', { p_initiative_id: id })
        .select('signup_id, hours')
        .order('signup_id')
        .range(from, to),
    ),
  ])
  const ownHours = new Map(details.map((row): [string, number | null] => [row.signup_id, row.hours]))
  return signups.map((signup) => ({
    name: signup.profiles?.profile_private?.full_name || signup.profiles?.display_name || null,
    classYear: signup.profiles?.grade ?? null,
    status: signup.status,
    confirmed: signup.confirmed_at !== null,
    attendedAt: signup.attended_at,
    method: signup.attendance_method,
    hours: ownHours.get(signup.id) ?? hoursOfAction,
  }))
}
