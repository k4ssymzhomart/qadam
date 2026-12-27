'use server'
// «Пожаловаться» (P4-S20) and what the school decides about it (P5-S8) [N9]. The database takes the reporter from the
// session. Nothing that is counted, logged or answered here says who it was: the reported person never learns it (docs/01
// §7.9).
import { refresh } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { formError } from '@/features/works/field-errors'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import { hideWorkSchema, keepItemSchema, reportSchema } from './schemas'

type Client = Awaited<ReturnType<typeof createClient>>
type Refused = { ok: false; error: AppError }

const LOST_FOR = 10 * 60_000
const DONE: ActionResult = { ok: true, data: undefined }
const refuse = (key: string): Refused => ({ ok: false, error: { key } })
const failed = (scope: string, error: { code: string; message: string }): Refused => {
  console.error({ scope: `reports.${scope}`, code: error.code })
  return { ok: false, error: dbError(error) }
}

// Reporting ------------------------------------------------------------------------------------------------------

/** Refusals of the trigger with words of their own */
const WORDS: Record<string, string> = {
  rate_limited: 'common.report.tooMany',
  cannot_report_own: 'errors.cannot_report_own',
}

export async function createReport(input: unknown): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: formError(parsed.error) }
  const { targetType: target_type, targetId: target_id, reason, details } = parsed.data
  const viewer = await requireViewer()
  const supabase = await createClient()

  // The school has the same report of mine already, and it is still open. Another reason or new words are a new report.
  // The school_admin and the admin read everybody's reports, but not whose they are (G9): they are not asked for theirs.
  const { data: mine } =
    viewer.isSchoolAdmin || viewer.isAdmin
      ? { data: null }
      : await supabase
          .from('reports')
          .select('details, created_at')
          .eq('target_type', target_type)
          .eq('target_id', target_id)
          .eq('reason', reason)
          .eq('status', 'open')
          .order('created_at', { ascending: false })
  const same = mine?.find((report) => details === null || report.details === details)
  if (same) {
    // A few minutes old: the first tap went through, and its answer got lost.
    if (Date.parse(same.created_at) > Date.now() - LOST_FOR) return DONE
    return refuse('common.report.already')
  }

  const { error } = await supabase.from('reports').insert({ target_type, target_id, reason, details })
  if (error) {
    const key = WORDS[error.message]
    const refused = failed('create', error)
    return key ? refuse(key) : refused
  }
  // Without the key of the actor and the grade, which every other event has
  await track('report_created', { reason }, { role: viewer.role, schoolId: viewer.schoolId, locale: viewer.locale })
  after(flushTelegram) // the school_admins
  return DONE
}

// The school's queue ---------------------------------------------------------------------------------------------

/** Only the school_admin reads what was reported, and only they decide. RLS and the RPC ask the same again. */
async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: { ok: false as const, error: formError(parsed.error) } }
  const viewer = await requireViewer()
  if (!viewer.isSchoolAdmin) return { stop: refuse('errors.forbidden') }
  return { v: parsed.data, viewer, supabase: await createClient() }
}

type Target = { type: string; id: string }
/** One report that says how things stand with the item: an open one, else the one that was decided on last */
const standOf = (supabase: Client, target: Target) =>
  supabase
    .from('reports')
    .select('status, resolved_by, resolved_at')
    .eq('target_type', target.type)
    .eq('target_id', target.id)
    .order('resolved_at', { ascending: false, nullsFirst: true })
    .limit(1)
    .maybeSingle()
type Stand = NonNullable<Awaited<ReturnType<typeof standOf>>['data']>

/** I have decided this a few minutes ago. */
const isMine = (last: Stand, viewer: Viewer, status: 'resolved' | 'dismissed') =>
  last.status === status && last.resolved_by === viewer.id && Date.parse(last.resolved_at ?? '') > Date.now() - LOST_FOR

/** Nothing is open any more, so the page was old. My own decision may be there, and only its answer got lost. */
function settled(mine: boolean): ActionResult {
  refresh()
  return mine ? DONE : refuse('admin.alreadyDecided')
}

/** What the author has read last about a hidden work. The audit log keeps it for the school. */
async function toldAuthor(supabase: Client, workId: string): Promise<string | null> {
  const { data } = await supabase
    .from('audit_log')
    .select('reason:details->>reason')
    .eq('action', 'work.hide')
    .eq('target_id', workId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data?.reason ?? null
}

/**
 * «Скрыть»: the author gets the reason, and everybody who has reported the work gets an answer. The reason does not go into
 * the reports: whoever has complained reads their own one, and it may name somebody.
 */
export async function hideReportedWork(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(hideWorkSchema, input)
  if (stop) return stop
  // Asked first: `moderate_work` writes to the author each time, and a colleague may have decided to keep the work
  const { data: last, error: unread } = await standOf(supabase, { type: 'work', id: v.workId })
  if (unread) return failed('hide.read', unread)
  if (!last) return refuse('errors.forbidden')
  if (last.status !== 'open')
    return settled(isMine(last, viewer, 'resolved') && (await toldAuthor(supabase, v.workId)) === v.reason)

  const { error } = await supabase.rpc('moderate_work', { p_work_id: v.workId, p_hidden: true, p_reason: v.reason })
  if (error) return failed('hide', error)
  after(flushTelegram)
  refresh()
  // No row is fine here: a colleague has closed them in this very moment, and the work is hidden
  const { error: unclosed } = await supabase
    .from('reports')
    .update({ status: 'resolved' })
    .eq('target_type', 'work')
    .eq('target_id', v.workId)
    .eq('status', 'open')
    .select('id')
  return unclosed ? failed('hide.close', unclosed) : DONE
}

/** `created_at` of the newest report on the screen, letter by letter as the database has written it */
const Seen = z.object({ seen: z.iso.datetime({ offset: true }).optional() })

/**
 * «Оставить»: when no report of a work is open any more, the database shows it again. A report that came after the page was
 * loaded has not been read by anybody: it stays in the queue, and the hold stays with it.
 */
export async function keepReportedItem(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(keepItemSchema.and(Seen), input)
  if (stop) return stop
  let close = supabase
    .from('reports')
    .update({ status: 'dismissed' })
    .eq('target_type', v.targetType)
    .eq('target_id', v.targetId)
    .eq('status', 'open')
  if (v.seen) close = close.lte('created_at', v.seen)
  const { data, error } = await close.select('id')
  if (error) return failed('keep', error)
  if (data.length === 0) {
    const { data: last, error: unread } = await standOf(supabase, { type: v.targetType, id: v.targetId })
    if (unread) return failed('keep.read', unread)
    return last ? settled(isMine(last, viewer, 'dismissed')) : refuse('errors.forbidden')
  }
  after(flushTelegram)
  refresh()
  return DONE
}

const WorkInput = z.object({ workId: z.uuid() })

/**
 * «Показать снова» on the review screen (G2): the author has fixed what the school had hidden. It takes the hold away as
 * well, so a work with an open report is refused: that screen does not show the report, and the queue is where it is read.
 */
export async function showWorkAgain(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(WorkInput, input)
  if (stop) return stop
  const [work, reports] = await Promise.all([
    supabase.from('works').select('is_hidden').eq('id', v.workId).maybeSingle(),
    supabase
      .from('reports')
      .select('id', { count: 'exact', head: true })
      .eq('target_type', 'work')
      .eq('target_id', v.workId)
      .eq('status', 'open'),
  ])
  const unread = work.error ?? reports.error
  if (unread) return failed('show.read', unread)
  if (!work.data) return refuse('errors.work_not_found')
  if (reports.count) return refuse('teacher.review.reportsFirst')
  if (work.data.is_hidden) {
    const { error } = await supabase.rpc('moderate_work', { p_work_id: v.workId, p_hidden: false })
    if (error) return failed('show', error)
  }
  refresh() // also when a colleague has shown it already
  return DONE
}
