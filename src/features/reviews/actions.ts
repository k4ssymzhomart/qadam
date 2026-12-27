'use server'
// What a teacher decides about a work (P5 §5.6) [F3.4, F4.1]. The first decision wins (docs/01 §7.6), and it counts only for
// the version that was on the screen (G3). The mark and the comment go to the database and nowhere else: no event and no
// log has them.
import { refresh } from 'next/cache'
import { after } from 'next/server'
import type { z } from 'zod'
import { bucket } from '@/features/analytics/buckets'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { formError } from '@/features/works/field-errors'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import { nextWaitingWork } from './queries'
import { reviewSchema } from './schemas'
import type { ReviewSaved } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type Refused = { ok: false; error: AppError }
type Review = z.output<typeof reviewSchema>

const refuse = (error: AppError): Refused => ({ ok: false, error })
const failed = (scope: string, error: { code: string; message: string }): Refused => {
  console.error({ scope: `reviews.${scope}`, code: error.code })
  return refuse(dbError(error))
}
/** The page was older than the database: it is read again under the message. */
const outdated = (error: AppError): Refused => {
  refresh()
  return refuse(error)
}
/**
 * The student has taken the work back, and drafts are invisible to staff. Here nothing is read again: the page would say
 * «Работа недоступна» before anybody has read why.
 */
const WITHDRAWN: AppError = { key: 'teacher.review.withdrawn' }
const CHANGED: AppError = { key: 'errors.work_changed' }
/** From the sending to the decision */
const TURNAROUND_HOURS = [0, 1, 4, 24, 72, 168]
const LOST_FOR = 10 * 60_000

/** What goes to `review_work`. Without a key the database takes null. */
function decisionOf(v: Review, lastGrade: number | null) {
  const accepted = v.decision === 'reviewed'
  const defended = accepted && v.defended
  return {
    p_decision: v.decision,
    p_grade: accepted ? (v.grade ?? lastGrade ?? undefined) : undefined, // a later defence sends the stored mark again
    p_comment: v.comment ?? undefined,
    p_defended: defended,
    p_defended_on: defended ? (v.defendedOn ?? undefined) : undefined,
  }
}

/** The work has left the state that the screen has shown. */
async function whoDecided(
  supabase: Client,
  viewer: Viewer,
  workId: string,
  schoolId: string,
  sent: ReturnType<typeof decisionOf>,
): Promise<ActionResult<ReviewSaved>> {
  const [work, review] = await Promise.all([
    supabase.from('works').select('status').eq('id', workId).maybeSingle(),
    supabase
      .from('work_reviews')
      .select(
        'id, reviewer_id, decision, grade, comment, defended_at, created_at, reviewer:profiles!work_reviews_reviewer_id_fkey(display_name)',
      )
      .eq('work_id', workId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  const error = work.error ?? review.error
  if (error) return failed('decided', error)
  if (!work.data || work.data.status === 'draft') return refuse(WITHDRAWN)

  const last = review.data
  // This very decision is there: a second tap, or its answer got lost. It is not counted twice.
  if (
    last?.reviewer_id === viewer.id &&
    last.decision === sent.p_decision &&
    last.grade === (sent.p_grade ?? null) &&
    last.comment === (sent.p_comment ?? null) &&
    Boolean(last.defended_at) === sent.p_defended &&
    Date.parse(last.created_at) > Date.now() - LOST_FOR
  ) {
    const [issued, nextWorkId] = await Promise.all([
      supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('review_id', last.id),
      nextWaitingWork(supabase, schoolId, workId),
    ])
    refresh()
    return { ok: true, data: { status: sent.p_decision, certificates: issued.count ?? 0, nextWorkId } }
  }
  const name = last?.reviewer?.display_name
  return outdated(
    // No name: that account is gone, or it is not of this school
    name ? { key: 'teacher.review.alreadyDone', values: { name } } : { key: 'teacher.initiatives.decided' },
  )
}

/**
 * «Принять работу», «На доработку», «Отметить защиту» and «Вернуть на доработку». `expected` is the status and `version` the
 * `submitted_at` that the screen has shown: between two looks the student may take the work back, change it and send it again.
 */
export async function reviewWork(input: unknown): Promise<ActionResult<ReviewSaved>> {
  const parsed = reviewSchema.safeParse(input)
  if (!parsed.success) return refuse(formError(parsed.error))
  const v = parsed.data
  const viewer = await requireViewer()
  if (!viewer.isStaff && !viewer.isAdmin) return refuse({ key: 'errors.forbidden' })
  const supabase = await createClient()

  const { data: before, error: unread } = await supabase
    .from('works')
    .select('status, defended_at, last_grade, submitted_at, revision_count, school_id')
    .eq('id', v.workId)
    .maybeSingle()
  if (unread) return failed('read', unread)
  if (!before || before.status === 'draft') return refuse(WITHDRAWN)
  // Also a reviewed work that a colleague has returned since, and that is here again: it waits, nobody has decided on it
  if (before.submitted_at !== v.version && (before.status === v.expected || before.status === 'submitted'))
    return outdated(CHANGED)

  const sent = decisionOf(v, before.last_grade)
  const decided = () => whoDecided(supabase, viewer, v.workId, before.school_id, sent)
  const defenceOnly = v.expected === 'reviewed' && v.decision === 'reviewed'
  if (before.status !== v.expected || (defenceOnly && before.defended_at)) return decided()

  const { data, error } = await supabase
    .rpc('review_work', { p_work_id: v.workId, ...sent, p_submitted_at: v.version, p_expected: v.expected })
    .single()
  // Somebody was faster between the two calls: the database compares both the status and the sending
  if (error?.message === 'not_reviewable') return decided()
  if (error?.message === 'work_changed') return outdated(CHANGED)
  if (error?.message === 'work_not_found') return refuse(WITHDRAWN)
  if (error?.message === 'invalid_input') return refuse({ key: 'teacher.review.dateBeforeSubmit', field: 'defendedOn' })
  if (error) return failed('review', error)

  const who = { userId: viewer.id, role: viewer.role, schoolId: before.school_id, locale: viewer.locale }
  const hours = (Date.now() - Date.parse(v.version)) / 3_600_000
  // With a defence that was there already these are its old certificates
  const issued = before.defended_at ? [] : data.certificate_codes
  const [nextWorkId] = await Promise.all([
    nextWaitingWork(supabase, before.school_id, v.workId),
    track(
      'work_reviewed',
      {
        outcome: v.decision,
        round: before.revision_count + 1,
        turnaround_hours_bucket: bucket(hours, TURNAROUND_HOURS),
      },
      who,
    ),
    ...issued.map(() => track('certificate_issued', { kind: 'project_defense' }, who)),
  ])
  after(flushTelegram)
  refresh()
  return { ok: true, data: { status: v.decision, certificates: data.certificate_codes.length, nextWorkId } }
}
