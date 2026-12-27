'use server'
// What others may see of a student (P2 §5.5, N5, N9). The database owns the committee switch and the consent rules.
import { refresh } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { pseudonymProblem } from '@/features/onboarding/schemas'
import { requireUserId, requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { signMyFiles } from './export-files'

const SignatureInput = z.object({
  display: z.enum(['pseudonym', 'name', 'anonymous']),
  pseudonym: z.string().trim().optional(),
})
const PseudonymInput = z.object({ pseudonym: z.string().trim() })

type Db = Awaited<ReturnType<typeof createClient>>
type SignatureColumns = Pick<
  Database['public']['Tables']['profile_private']['Update'],
  'author_display_default' | 'pseudonym'
>

/** Why the caller may not take this pseudonym, or null. Uniqueness shows only when it is written. */
async function pseudonymRefusal(supabase: Db, id: string, pseudonym: string): Promise<AppError | null> {
  const { data: me, error } = await supabase
    .from('profile_private')
    .select('first_name, last_name, pseudonym')
    .eq('user_id', id)
    .maybeSingle()
  if (error) return dbError(error)
  // The generated `qadam-xxxxx` holds the brand, which a chosen one may not: keeping it is always fine.
  if (pseudonym === me?.pseudonym) return null
  const key = pseudonymProblem(pseudonym, { firstName: me?.first_name ?? '', lastName: me?.last_name ?? '' })
  return key ? { key, field: 'pseudonym' } : null
}

async function writeSignature(supabase: Db, id: string, values: SignatureColumns): Promise<ActionResult> {
  const { error } = await supabase.from('profile_private').update(values).eq('user_id', id)
  if (!error) return { ok: true, data: undefined }
  return error.code === '23505'
    ? { ok: false, error: { key: 'errors.pseudonym_taken', field: 'pseudonym' } }
    : { ok: false, error: dbError(error) }
}

/** The default signature. Onboarding asks for the pseudonym on the same screen and sends it along. */
export async function saveSignature(input: unknown): Promise<ActionResult> {
  const parsed = SignatureInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invalid_input' } }
  const { display, pseudonym } = parsed.data
  const supabase = await createClient()
  const id = await requireUserId(supabase)
  const refusal = pseudonym === undefined ? null : await pseudonymRefusal(supabase, id, pseudonym)

  if (display === 'pseudonym') {
    if (refusal) return { ok: false, error: refusal }
    return writeSignature(supabase, id, { author_display_default: display, pseudonym })
  }
  // Another choice hides the field: the pseudonym is still theirs (the showcase uses it for grades 5–8), but one that
  // cannot be saved must not hold up a signature that does not need it.
  const saved = await writeSignature(supabase, id, { author_display_default: display })
  if (saved.ok && pseudonym !== undefined && !refusal) await writeSignature(supabase, id, { pseudonym })
  return saved
}

/** Only the pseudonym: the signature stays as it was chosen (P2-S15). */
export async function savePseudonym(input: unknown): Promise<ActionResult> {
  const parsed = PseudonymInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invalid_input', field: 'pseudonym' } }
  const { pseudonym } = parsed.data
  const supabase = await createClient()
  const id = await requireUserId(supabase)
  const refusal = await pseudonymRefusal(supabase, id, pseudonym)
  if (refusal) return { ok: false, error: refusal }
  const saved = await writeSignature(supabase, id, { pseudonym })
  if (saved.ok) refresh()
  return saved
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

/** Everything the product stores about the caller, for a file the browser saves (N6, P7-S15); five a day. */
export async function exportMyData(): Promise<ActionResult<{ json: string }>> {
  const supabase = await createClient()
  const { id: userId, role, schoolId, grade, locale } = await requireViewer()
  const { data, error } = await supabase.rpc('export_my_data')
  if (error) return { ok: false, error: dbError(error) }
  const files_signed = await signMyFiles(supabase, data)
  await track('export_created', { format: 'json', scope: 'my_data' }, { userId, role, schoolId, grade, locale })
  return { ok: true, data: { json: JSON.stringify({ ...(data as object), files_signed }, null, 2) } }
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
