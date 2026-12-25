// The one browser call behind every scan, tick and walk-in (P3 §5.7). The database decides who may mark whom.
import { dbError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/client'
import type { MarkRow } from '../types'

export type MarkRequest = { token: string } | { userId: string; present?: boolean; walkIn?: boolean }
export type MarkAnswer = MarkRow | { error: string }

const RETRY_AFTER_MS = 1000
/** The scanner waits no longer for an answer, so neither does a tick. */
const ANSWER_WITHIN_MS = 8000

/** `null` when no answer came: the connection broke, the server failed or took too long. */
async function ask(initiativeId: string, request: MarkRequest): Promise<MarkAnswer | null> {
  const who =
    'token' in request
      ? { p_participant_token: request.token }
      : { p_user_id: request.userId, p_present: request.present ?? true, p_allow_walk_in: request.walkIn ?? false }
  const { data, error, status } = await createClient()
    .rpc('mark_attendance', { p_initiative_id: initiativeId, ...who })
    .abortSignal(AbortSignal.timeout(ANSWER_WITHIN_MS))
  if (error) return status === 0 || status >= 500 ? null : { error: dbError(error).key }
  return data[0] ?? { error: 'errors.generic' }
}

/**
 * Asks again once after a second when no answer came: marking twice changes nothing. Never kept for later: a mark that
 * did not arrive is taken back on the screen, so the organiser sees who still has to be marked.
 */
export async function callMark(initiativeId: string, request: MarkRequest): Promise<MarkAnswer> {
  if (!navigator.onLine) return { error: 'errors.offline' }
  const first = await ask(initiativeId, request)
  if (first) return first
  await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS))
  const second = navigator.onLine ? await ask(initiativeId, request) : null
  return second ?? { error: navigator.onLine ? 'errors.generic' : 'errors.offline' }
}
