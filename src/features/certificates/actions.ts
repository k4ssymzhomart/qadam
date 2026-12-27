'use server'
// «Проверить сертификат» on /verify (P5-S21): for everybody, with or without an account. P7 builds the page of a code.
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getLocale } from 'next-intl/server'
import type { z } from 'zod'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { formError } from '@/features/works/field-errors'
import type { Locale } from '@/i18n/locales'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { formatGrade } from '@/lib/grade'
import { renderQrSvg } from '@/lib/qr'
import { searchWords } from '@/lib/search-words'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { isReplaced } from './awards'
import { normalizeCertificateCode } from './code'
import * as S from './staff-schemas'
import type { StudentOption, VerifyView } from './staff-types'
import { getVerifyView, trackCheck, verifyUrl } from './verify'

/** Only what has the shape of a code becomes an address; whether it exists says the page it leads to. */
export async function goToCertificate(input: unknown): Promise<ActionResult> {
  const typed = (input as { code?: unknown } | null)?.code
  const code = typeof typed === 'string' ? normalizeCertificateCode(typed) : null
  if (!code) return { ok: false, error: { key: 'verify.wrongFormat', field: 'code' } }
  redirect(`/verify/${code}`)
}

// The check and the staff (P7 §5.5) --------------------------------------------------------------------------
// RLS decides which certificates somebody can read; a row that is not there for them is «not found», whatever the reason.
// The RPCs check once more who may do what.

type Client = Awaited<ReturnType<typeof createClient>>
type Refused = { ok: false; error: AppError }

const staff = (v: Viewer) => v.isStaff || v.isAdmin
const manager = (v: Viewer) => v.isSchoolAdmin || v.isAdmin

/** Refusals that say that the page shows something that is over: it is read again under the message. */
const OLD_PAGE: readonly string[] = [
  'certificate_not_found',
  'correction_window_closed',
  'invalid_transition',
  'not_a_student',
  'recipient_deleted',
  'recipient_not_found',
]

const refuse = (key: string): Refused => ({ ok: false, error: { key } })
const outdated = (key: string): Refused => {
  refresh()
  return refuse(key)
}
const failed = (scope: string, error: { code: string; message: string }): Refused => {
  console.error({ scope: `certificates.${scope}`, code: error.code })
  if (OLD_PAGE.includes(error.message)) refresh()
  return { ok: false, error: dbError(error) }
}

async function open<T extends z.ZodType>(schema: T, input: unknown, allowed: (v: Viewer) => boolean = () => true) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: { ok: false as const, error: formError(parsed.error) } }
  const viewer = await requireViewer()
  if (!allowed(viewer)) return { stop: refuse('errors.forbidden') }
  return { v: parsed.data, viewer, supabase: await createClient() }
}

const busy = new Map<string, Promise<unknown>>()
/**
 * One after the other, for the same award or certificate: whoever comes second reads the row again and finds it done, and
 * nothing is counted twice. Between two servers the RPCs see to it (P7 G6, G8).
 */
async function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const mine = (busy.get(key) ?? Promise.resolve()).then(work, work)
  busy.set(key, mine)
  try {
    return await mine
  } finally {
    if (busy.get(key) === mine) busy.delete(key)
  }
}

const readCertificate = (supabase: Client, code: string) =>
  supabase
    .from('certificates')
    .select('status, title, hours, recipient_id, issued_by, revoked_by, revoke_reason, updated_at')
    .eq('code', code)
    .maybeSingle()
type Certificate = NonNullable<Awaited<ReturnType<typeof readCertificate>>['data']>

/** Refused, because somebody on another server was a moment faster: with the very thing that was asked for? */
async function doneElsewhere(
  supabase: Client,
  code: string,
  status: Certificate['status'],
  refusal: { message: string },
): Promise<boolean> {
  if (refusal.message !== 'invalid_transition') return false
  const { data } = await readCertificate(supabase, code)
  return data?.status === status && !isReplaced(data)
}

/**
 * The PDFs that were kept of a certificate that is no longer valid. It runs after the answer: the route has stopped serving
 * them already, so nobody waits for the Storage, and one that fails does not turn what is done into an error.
 */
async function dropPdfs(recipientId: string | null, code: string): Promise<void> {
  if (!recipientId) return
  const folder = `${recipientId}/${code}`
  try {
    const kept = createAdminClient().storage.from('certificates')
    const { data: files, error: unread } = await kept.list(folder)
    if (unread) throw unread
    if (files.length === 0) return
    const { error } = await kept.remove(files.map(({ name }) => `${folder}/${name}`))
    if (error) throw error
  } catch {
    // Without the reason: it may name the path, and that holds a person's id and the code.
    console.error({ scope: 'certificates.pdfs', code: 'not_removed' })
  }
}

/** «Показать QR»: for whoever may open the certificate itself */
export async function getVerifyQrSvg(input: unknown): Promise<ActionResult<{ svg: string }>> {
  const { stop, v, supabase } = await open(S.CertificateCode, input)
  if (stop) return stop
  const { data, error } = await supabase.from('certificates').select('code').eq('code', v.code).maybeSingle()
  if (error) return failed('qr', error)
  if (!data) return refuse('errors.certificate_not_found')
  return { ok: true, data: { svg: await renderQrSvg(verifyUrl(data.code)) } }
}

/** «Проверить грамоту» in the portfolio of a student: what the page /verify/[code] says, in a sheet */
export async function verifyCode(input: unknown): Promise<ActionResult<VerifyView>> {
  const { stop, v, viewer } = await open(S.TypedCode, input)
  if (stop) return stop
  const view = await getVerifyView(v.code, (await getLocale()) as Locale)
  await trackCheck(view, viewer)
  return { ok: true, data: view }
}

const SECOND_TAP = 2 * 60_000

/** «Выдать награду» (P7-S5): the day of the certificate is today. */
export async function issueAward(input: unknown): Promise<ActionResult<{ code: string }>> {
  const { stop, v, viewer, supabase } = await open(S.Award, input, staff)
  if (stop) return stop
  const given = await inTurn([viewer.id, v.userId, v.title].join(), () => giveAward(supabase, viewer, v))
  if (given.ok) refresh()
  return given
}

async function giveAward(
  supabase: Client,
  viewer: Viewer,
  { userId, title }: z.output<typeof S.Award>,
): Promise<ActionResult<{ code: string }>> {
  // The RPC takes every student of the school, also one whom the school has not confirmed or does not confirm any more.
  const { data: student, error: unread } = await supabase
    .from('profiles')
    .select('role, school_id, school_verified_at')
    .eq('id', userId)
    .maybeSingle()
  if (unread) return failed('award.student', unread)
  const ours = viewer.isAdmin || student?.school_id === viewer.schoolId
  if (!ours || student?.role !== 'student' || !student.school_verified_at) return outdated('errors.recipient_not_found')

  const { data: same, error: unsure } = await supabase
    .from('certificates')
    .select('code')
    .eq('kind', 'award')
    .eq('status', 'issued')
    .eq('issued_by', viewer.id)
    .eq('recipient_id', userId)
    .eq('title', title)
    .is('hackathon_id', null) // a prize of a hackathon that is called the same
    .gte('issued_at', new Date(Date.now() - SECOND_TAP).toISOString())
    .limit(1)
    .maybeSingle()
  if (unsure) return failed('award.twice', unsure)
  if (same) return { ok: true, data: same }

  const { data: code, error } = await supabase.rpc('issue_award_certificate', { p_user_id: userId, p_title: title })
  if (error) return failed('award', error)
  await track(
    'certificate_issued',
    { kind: 'award' },
    { userId: viewer.id, role: viewer.role, schoolId: viewer.schoolId, grade: viewer.grade, locale: viewer.locale },
  )
  after(flushTelegram)
  return { ok: true, data: { code } }
}

/** «Отозвать грамоту»: the school_admin, or the teacher who has issued it */
export async function revokeCertificate(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.Revocation, input, staff)
  if (stop) return stop
  return inTurn(v.code, async () => {
    const { data: row, error: unread } = await readCertificate(supabase, v.code)
    if (unread) return failed('revoke.read', unread)
    if (!row) return outdated('errors.certificate_not_found')
    if (!manager(viewer) && row.issued_by !== viewer.id) return refuse('errors.forbidden')

    // Its successor is valid: «отозвана» would be half of the truth.
    if (isReplaced(row)) return outdated('errors.invalid_transition')
    // Revoked already, by a second tap or a colleague: the first reason stays, and the student has been told.
    if (row.status === 'issued') {
      const { error } = await supabase.rpc('revoke_certificate', { p_code: v.code, p_reason: v.reason })
      if (!error) after(flushTelegram)
      else if (!(await doneElsewhere(supabase, v.code, 'revoked', error))) return failed('revoke', error)
    }
    after(() => dropPdfs(row.recipient_id, v.code))
    refresh()
    return { ok: true, data: undefined }
  })
}

/**
 * «Восстановить»: the school_admin. One that was replaced stays revoked: the new certificate says something else. So does one
 * whose hours were corrected since (P7 G9); the page is read again then, and offers «Исправить грамоту» alone.
 */
export async function reinstateCertificate(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.CertificateCode, input, manager)
  if (stop) return stop
  return inTurn(v.code, async () => {
    const { data: row, error: unread } = await readCertificate(supabase, v.code)
    if (unread) return failed('reinstate.read', unread)
    if (!row) return outdated('errors.certificate_not_found')
    if (row.status === 'revoked') {
      if (isReplaced(row)) return outdated('errors.forbidden')
      const { error } = await supabase.rpc('revoke_certificate', { p_code: v.code, p_reinstate: true })
      if (error && !(await doneElsewhere(supabase, v.code, 'issued', error))) return failed('reinstate', error)
    }
    refresh()
    return { ok: true, data: undefined }
  })
}

/**
 * «Исправить грамоту»: a new code takes the place of the old certificate, which is revoked now or has been before. `hours` is
 * the corrected total and changes what the student has booked, so it comes only when somebody has changed it (`hoursToSend`).
 */
export async function reissueCertificate(input: unknown): Promise<ActionResult<{ code: string }>> {
  const { stop, v, viewer, supabase } = await open(S.Correction, input, manager)
  if (stop) return stop
  return inTurn(v.code, async () => {
    const replacedBy = (recipientId: string | null, code: string): ActionResult<{ code: string }> => {
      after(() => dropPdfs(recipientId, v.code))
      refresh()
      return { ok: true, data: { code } }
    }

    let { data: row, error: unread } = await readCertificate(supabase, v.code)
    if (row && !isReplaced(row)) {
      const { data: code, error } = await supabase.rpc('reissue_certificate', {
        p_code: v.code,
        p_reason: v.reason,
        ...(v.hours !== undefined && { p_hours: v.hours }),
        ...(v.title !== undefined && { p_title: v.title }),
      })
      if (!error) {
        after(flushTelegram)
        return replacedBy(row.recipient_id, code)
      }
      if (error.message !== 'invalid_transition') return failed('reissue', error)
      // Somebody was a moment faster, on another server
      ;({ data: row, error: unread } = await readCertificate(supabase, v.code))
    }
    if (unread) return failed('reissue.read', unread)
    if (!row) return outdated('errors.certificate_not_found')
    const code = await sameCorrection(supabase, viewer, row, v)
    return code ? replacedBy(row.recipient_id, code) : outdated('errors.invalid_transition')
  })
}

/** The new code, when this person has made this very correction: a second tap, or the answer to the first one got lost. */
async function sameCorrection(
  supabase: Client,
  viewer: Viewer,
  old: Certificate,
  { reason, title = old.title, hours }: z.output<typeof S.Correction>,
): Promise<string | null> {
  // As `reissue_certificate` writes it
  const mark = [...`reissued: ${reason}`].slice(0, 500).join('')
  if (old.revoked_by !== viewer.id || old.revoke_reason !== mark || !old.recipient_id) return null
  const { data } = await supabase
    .from('certificates')
    .select('code, title, hours')
    .eq('recipient_id', old.recipient_id)
    .eq('issued_by', viewer.id)
    .eq('issued_at', old.updated_at) // one transaction has written both
    .limit(1)
    .maybeSingle()
  // Without hours the database takes those that are booked
  return data?.title === title && (hours === undefined || data.hours === (hours || null)) ? data.code : null
}

const FOUND = 10
/**
 * The search of the award sheet: confirmed students of the school. It goes through an action, so that no name stands in an
 * address. «Аружан С.» is made of the legal name, which therefore finds both.
 */
export async function searchSchoolStudents(input: unknown): Promise<ActionResult<StudentOption[]>> {
  const { stop, v, viewer, supabase } = await open(S.StudentQuery, input, (person) => person.isStaff)
  if (stop) return stop
  const words = searchWords(v.q.toLowerCase())
  if (words.length === 0 || !viewer.schoolId) return { ok: true, data: [] }
  let request = supabase
    .from('profile_private')
    .select('user_id, full_name, profiles!profile_private_user_id_fkey!inner(display_name, avatar_preset, grade)')
    .eq('profiles.school_id', viewer.schoolId)
    .eq('profiles.role', 'student')
    .not('profiles.school_verified_at', 'is', null)
  for (const word of words) request = request.ilike('full_name', `%${word.replace(/[\\%_]/g, '\\$&')}%`)
  const { data, error } = await request.order('full_name').order('user_id').limit(100)
  if (error) return failed('students', error)

  // «Ким» first, «Акимова» after it
  const begins = (name: string | null) => {
    const parts = (name ?? '').toLowerCase().split(' ')
    return words.every((word) => parts.some((part) => part.startsWith(word)))
  }
  const locale = (await getLocale()) as Locale
  return {
    ok: true,
    data: data
      .toSorted((a, b) => Number(begins(b.full_name)) - Number(begins(a.full_name)))
      .slice(0, FOUND)
      .map(({ user_id, full_name, profiles }) => ({
        id: user_id,
        name: full_name ?? profiles.display_name,
        gradeLabel: profiles.grade ? formatGrade(profiles.grade, locale) : null,
        avatarPreset: profiles.avatar_preset,
      })),
  }
}
