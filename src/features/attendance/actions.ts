'use server'
// What a curator does with the list of an action (P3 §5.7). Marking itself is a browser call (`mark_attendance`).
import { refresh } from 'next/cache'
import { after } from 'next/server'
import type { z } from 'zod'
import { bucket } from '@/features/analytics/buckets'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import * as S from './schemas'

const refuse = (key: string, field?: string) => ({ ok: false as const, error: { key, field } })
const failed = (scope: string, error: { code: string; message: string }) => {
  console.error({ scope: `attendance.${scope}`, code: error.code })
  return { ok: false as const, error: dbError(error) }
}

async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: refuse('errors.invalid_input', parsed.error.issues[0]?.path[0]?.toString()) }
  const viewer = await requireViewer()
  return { v: parsed.data, viewer, supabase: await createClient() }
}

const COUNTS = [0, 1, 6, 21, 51]
const HOURS = [0, 1, 11, 51]
const LAG = [0, 24, 72]

/** «Подтвердить и выдать грамоты»: hours, certificates and notifications in one transaction. */
export async function confirmAttendance(input: unknown): Promise<ActionResult<{ issued: number; capped: number }>> {
  const { stop, v, viewer, supabase } = await open(S.InitiativeId, input)
  if (stop) return stop
  // Without ids and hours the whole list is confirmed, each row with its own hours.
  const { data: rows, error } = await supabase.rpc('confirm_attendance', { p_initiative_id: v.initiativeId })
  if (error) return failed('confirm', error)

  // A second tap confirms nobody, and an empty list is no news either.
  if (rows.length > 0) {
    const who = {
      userId: viewer.id,
      role: viewer.role,
      schoolId: viewer.schoolId,
      grade: viewer.grade,
      locale: viewer.locale,
    }
    const { data: action } = await supabase.from('initiatives').select('ends_at').eq('id', v.initiativeId).maybeSingle()
    const lag = action ? (Date.now() - Date.parse(action.ends_at)) / 3_600_000 : 0
    const total = rows.reduce((sum, row) => sum + row.hours, 0)
    await Promise.all([
      track(
        'participants_confirmed',
        {
          attended_bucket: bucket(rows.length, COUNTS),
          hours_total_bucket: bucket(total, HOURS),
          lag_hours_bucket: bucket(lag, LAG),
        },
        who,
      ),
      ...rows.map((row) =>
        track('certificate_issued', { kind: row.hours > 0 ? 'volunteer_hours' : 'participation' }, who),
      ),
    ])
    after(flushTelegram)
  }
  refresh()
  return { ok: true, data: { issued: rows.length, capped: rows.filter((row) => row.capped).length } }
}

/** «Изменить часы» before the confirmation */
export async function setSignupHours(input: unknown): Promise<ActionResult<{ hours: number }>> {
  const { stop, v, supabase } = await open(S.SignupHours, input)
  if (stop) return stop
  const { data, error } = await supabase.rpc('set_signup_hours', {
    p_signup_id: v.signupId,
    p_hours: v.hours,
    p_reason: v.reason,
  })
  if (error) return failed('hours', error)
  refresh()
  return { ok: true, data: { hours: data } }
}

/**
 * «Изменить часы» after it: the school_admin, within 7 days, once the certificate is revoked. One that is valid is corrected as a
 * whole (P7 §0 item 15): a page that is older than the certificate may still offer the hours alone.
 */
export async function adjustHours(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.HoursCorrection, input)
  if (stop) return stop
  const { data: valid, error: unread } = await supabase
    .from('certificates')
    .select('code')
    .eq('signup_id', v.signupId)
    .eq('status', 'issued')
    .limit(1)
  if (unread) return failed('adjust.certificate', unread)
  if (valid.length > 0) {
    refresh()
    return refuse('errors.invalid_transition')
  }
  const { error } = await supabase.rpc('adjust_hours', { p_signup_id: v.signupId, p_hours: v.hours, p_note: v.note })
  if (error) return failed('adjust', error)
  refresh()
  return { ok: true, data: undefined }
}

/** «Добавить место и отметить»: one more place. `null` = the action has no limit, so nothing was in the way. */
export async function raiseCapacity(input: unknown): Promise<ActionResult<{ capacity: number | null }>> {
  const { stop, v, supabase } = await open(S.InitiativeId, input)
  if (stop) return stop
  // The write names the number it has read, so two curators at once add two places. The slower one tries again.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: row, error: unread } = await supabase
      .from('initiatives')
      .select('capacity')
      .eq('id', v.initiativeId)
      .maybeSingle()
    if (unread) return failed('capacity', unread)
    if (!row) return refuse('errors.forbidden')
    if (row.capacity === null) return { ok: true, data: { capacity: null } }

    const capacity = row.capacity + 1
    const { data, error } = await supabase
      .from('initiatives')
      .update({ capacity })
      .eq('id', v.initiativeId)
      .eq('capacity', row.capacity)
      .select('id')
    if (error) return failed('capacity', error)
    if (data.length > 0) {
      after(flushTelegram) // a place may go to the first in the queue
      refresh()
      return { ok: true, data: { capacity } }
    }
  }
  return refuse('errors.forbidden')
}
