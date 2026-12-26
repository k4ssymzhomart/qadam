'use server'
// «Пожаловаться» (P4-S20). The database takes the reporter from the session. Nothing that is counted or logged here says
// who it was: the reported person never learns it (docs/01 §7.9).
import { track } from '@/features/analytics/track'
import { formError } from '@/features/works/field-errors'
import { requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import { reportSchema } from './schemas'

const LOST_FOR = 10 * 60_000
/** Refusals of the trigger that Δ5 brings, with words of their own */
const WORDS: Record<string, string> = {
  rate_limited: 'common.report.tooMany',
  cannot_report_own: 'errors.forbidden',
}

export async function createReport(input: unknown): Promise<ActionResult> {
  const parsed = reportSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: formError(parsed.error) }
  const { targetType: target_type, targetId: target_id, reason, details } = parsed.data
  const viewer = await requireViewer()
  const supabase = await createClient()

  // The school has the same report of mine already, and it is still open. Another reason or new words are a new report.
  const { data: mine } = await supabase
    .from('reports')
    .select('details, created_at')
    .eq('reporter_id', viewer.id)
    .eq('target_type', target_type)
    .eq('target_id', target_id)
    .eq('reason', reason)
    .eq('status', 'open')
    .order('created_at', { ascending: false })
  const same = mine?.find((report) => details === null || report.details === details)
  if (same) {
    // A few minutes old: the first tap went through, and its answer got lost.
    if (Date.parse(same.created_at) > Date.now() - LOST_FOR) return { ok: true, data: undefined }
    return { ok: false, error: { key: 'common.report.already' } }
  }

  const { error } = await supabase.from('reports').insert({ target_type, target_id, reason, details })
  if (error) {
    console.error({ scope: 'reports.create', code: error.code })
    const key = WORDS[error.message]
    return { ok: false, error: key ? { key } : dbError(error) }
  }
  // Without the key of the actor and the grade, which every other event has
  await track('report_created', { reason }, { role: viewer.role, schoolId: viewer.schoolId, locale: viewer.locale })
  return { ok: true, data: undefined }
}
