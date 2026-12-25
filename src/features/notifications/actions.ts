'use server'
import { refresh } from 'next/cache'
import { z } from 'zod'
import { requireUserId } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'

const ReadInput = z.object({ ids: z.array(z.uuid()).max(100).optional() })

/** The given ones, or all of them without `ids` («Отметить все прочитанными»). */
export async function markNotificationsRead(input: unknown = {}): Promise<ActionResult> {
  const parsed = ReadInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invalid_input' } }
  const { ids } = parsed.data
  const supabase = await createClient()
  const userId = await requireUserId(supabase)
  if (ids?.length === 0) return { ok: true, data: undefined }

  const unread = supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null)
  const { error } = await (ids ? unread.in('id', ids) : unread)
  if (error) {
    console.error({ scope: 'notifications.read', code: error.code })
    return { ok: false, error: dbError(error) }
  }
  // Rows that were merely seen keep their unread look for this visit (P3-S22), so the page stays as it is.
  if (!ids) refresh()
  return { ok: true, data: undefined }
}
