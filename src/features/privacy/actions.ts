'use server'
// What others may see of a student (P2 §5.5, N5, N9). The database owns the committee switch and the consent rules.
import { refresh } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { pseudonymProblem } from '@/features/onboarding/schemas'
import { requireUserId } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'

const Signature = z.discriminatedUnion('display', [
  z.object({ display: z.literal('pseudonym'), pseudonym: z.string().trim() }),
  z.object({ display: z.enum(['name', 'anonymous']) }),
])

export async function saveSignature(input: unknown): Promise<ActionResult> {
  const parsed = Signature.safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invalid_input' } }
  const v = parsed.data
  const supabase = await createClient()
  const id = await requireUserId(supabase)

  if (v.display === 'pseudonym') {
    const { data: me } = await supabase
      .from('profile_private')
      .select('first_name, last_name, pseudonym')
      .eq('user_id', id)
      .maybeSingle()
    // The generated `qadam-xxxxx` holds the brand, which a chosen one may not: keeping it is always fine.
    const key =
      v.pseudonym === me?.pseudonym
        ? null
        : pseudonymProblem(v.pseudonym, { firstName: me?.first_name ?? '', lastName: me?.last_name ?? '' })
    if (key) return { ok: false, error: { key, field: 'pseudonym' } }
  }

  const { error } = await supabase
    .from('profile_private')
    .update({ author_display_default: v.display, ...(v.display === 'pseudonym' && { pseudonym: v.pseudonym }) })
    .eq('user_id', id)
  if (!error) return { ok: true, data: undefined }
  return error.code === '23505'
    ? { ok: false, error: { key: 'errors.pseudonym_taken', field: 'pseudonym' } }
    : { ok: false, error: dbError(error) }
}

export async function setCommitteeVisibility(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ visible: z.boolean() }).safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invalid_input' } }
  const supabase = await createClient()
  await requireUserId(supabase)
  const { error } = await supabase.rpc('set_committee_visibility', { p_visible: parsed.data.visible })
  return error ? { ok: false, error: dbError(error) } : { ok: true, data: undefined }
}

/** Asks the school to record a parent's consent; at most once a week (then `errors.rate_limited`). */
export async function requestGuardianConsent(): Promise<ActionResult> {
  const supabase = await createClient()
  await requireUserId(supabase)
  const { error } = await supabase.rpc('request_guardian_consent')
  if (error) return { ok: false, error: dbError(error) }
  after(flushTelegram)
  return { ok: true, data: undefined }
}

/** Everything the product stores about the caller, for a file the browser saves (N6); five a day. */
export async function exportMyData(): Promise<ActionResult<{ json: string }>> {
  const supabase = await createClient()
  await requireUserId(supabase)
  const { data, error } = await supabase.rpc('export_my_data')
  if (error) return { ok: false, error: dbError(error) }
  return { ok: true, data: { json: JSON.stringify(data, null, 2) } }
}

/** Deletion runs in 7 days; this device signs out now, and signing in again offers to cancel. */
export async function requestAccountDeletion(): Promise<ActionResult> {
  const supabase = await createClient()
  await requireUserId(supabase)
  const { error } = await supabase.rpc('request_account_deletion')
  if (error) return { ok: false, error: dbError(error) }
  await supabase.auth.signOut({ scope: 'local' })
  return { ok: true, data: undefined }
}

export async function cancelAccountDeletion(): Promise<ActionResult> {
  const supabase = await createClient()
  await requireUserId(supabase)
  const { error } = await supabase.rpc('cancel_account_deletion')
  if (error) return { ok: false, error: dbError(error) }
  refresh()
  return { ok: true, data: undefined }
}
