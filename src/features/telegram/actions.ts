'use server'
// Linking Telegram and choosing what it gets (P7 §5.5). RLS lets everybody read and remove their own link and write their own
// preferences; a link is made only by the bot, with the token that starts here.
import { refresh } from 'next/cache'
import { z } from 'zod'
import { translatorsFor } from '@/features/notifications/translators'
import { requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { renderQrSvg } from '@/lib/qr'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { telegramApi } from './api'
import { telegramBot, telegramSendingEnabled } from './config'
import { loadCoupon, sendCouponPhoto } from './coupon'
import { MUTABLE_KINDS } from './groups'
import { attempt, book } from './send'

const DONE: ActionResult = { ok: true, data: undefined }
const refuse = (key: string) => ({ ok: false as const, error: { key } })
const failed = (scope: string, error: { code: string; message: string }) => {
  console.error({ scope: `telegram.${scope}`, code: error.code })
  return { ok: false as const, error: dbError(error) }
}

/** `create_telegram_link_token` gives a token for ten minutes */
const LINK_LASTS_MS = 10 * 60_000
export type TelegramLinkStart = {
  /** Opens the chat with «Start»; the bot links the account that asked for it. */
  url: string
  /** The same address for a phone beside this screen */
  qrSvg: string
  /** ISO */
  expiresAt: string
}

/** «Связать Telegram». A second call makes the first link worthless. */
export async function startTelegramLink(): Promise<ActionResult<TelegramLinkStart>> {
  await requireViewer()
  const bot = telegramBot()
  if (!bot) return refuse('errors.telegram_unavailable')
  const expiresAt = new Date(Date.now() + LINK_LASTS_MS).toISOString()
  const { data: token, error } = await (await createClient()).rpc('create_telegram_link_token')
  if (error) return failed('start', error)
  const url = `https://t.me/${bot.username}?start=${token}`
  return { ok: true, data: { url, qrSvg: await renderQrSvg(url), expiresAt } }
}

/** For the page that waits for «Start» in the bot: `null` until the account is linked. Once it is, the page is read again. */
export async function checkTelegramLink(): Promise<ActionResult<{ username: string | null } | null>> {
  const viewer = await requireViewer()
  const { data, error } = await (
    await createClient()
  )
    .from('telegram_links')
    .select('username')
    .eq('user_id', viewer.id)
    .maybeSingle()
  if (error) return failed('check', error)
  if (data) refresh()
  return { ok: true, data }
}

/** «Отвязать»; done as well when the bot was faster (`/unlink`). */
export async function unlinkTelegram(): Promise<ActionResult> {
  const viewer = await requireViewer()
  const { error } = await (await createClient()).from('telegram_links').delete().eq('user_id', viewer.id)
  if (error) return failed('unlink', error)
  refresh()
  return DONE
}

const Prefs = z.object({ telegram: z.boolean(), muted: z.array(z.enum(MUTABLE_KINDS)).max(MUTABLE_KINDS.length) })
/** Both values together, as the settings show them (`withGroup`). They count for rows that wait already, too. */
export async function saveNotificationPrefs(input: unknown): Promise<ActionResult> {
  const parsed = Prefs.safeParse(input)
  if (!parsed.success) return refuse('errors.invalid_input')
  const viewer = await requireViewer()
  const { data, error } = await (
    await createClient()
  )
    .from('profile_private')
    .update({
      notification_prefs: { telegram: parsed.data.telegram, telegram_muted: [...new Set(parsed.data.muted)] },
    })
    .eq('user_id', viewer.id)
    .select('user_id')
    .maybeSingle()
  if (error) return failed('prefs', error)
  if (!data) return refuse('errors.forbidden')
  refresh()
  return DONE
}

// The query finds the person's own coupon or nothing. Not `launchSlug`: its file names every text of the campaign form, and
// each page with a Telegram button would have to carry them.
const Coupon = z.object({
  slug: z
    .string()
    .max(40)
    .regex(/^[\w-]+$/),
})
/** «Получить купон в Telegram» for a linked person: the same photo as after `/coupon`. `redeemed` and `void` were answered in words. */
export async function sendCouponToTelegram(
  input: unknown,
): Promise<ActionResult<{ state: 'active' | 'redeemed' | 'void' }>> {
  const parsed = Coupon.safeParse(input)
  if (!parsed.success) return refuse('errors.invalid_input')
  const viewer = await requireViewer()
  if (!telegramSendingEnabled()) return refuse('errors.telegram_unavailable')
  const supabase = await createClient()
  const [{ data: link, error }, coupon] = await Promise.all([
    supabase.from('telegram_links').select('chat_id').eq('user_id', viewer.id).maybeSingle(),
    // The person's own rights are enough to read their coupon.
    loadCoupon(supabase, viewer.id, parsed.data).catch(() => undefined),
  ])
  if (error) return failed('link', error)
  if (!link) return refuse('errors.telegram_not_linked')
  if (!coupon) return refuse(coupon === null ? 'errors.coupon_not_found' : 'errors.generic')

  let state: 'active' | 'redeemed' | 'void' = 'active'
  const outcome = await attempt([], async () => {
    state = await sendCouponPhoto(telegramApi(), link.chat_id, coupon, translatorsFor(viewer.locale))
  })
  // Only the secret key may write down that the bot was stopped.
  if (outcome.blocked) {
    await book(createAdminClient(), { userId: viewer.id, chatId: link.chat_id, ids: [] }, outcome)
    return refuse('errors.telegram_blocked')
  }
  return outcome.status === 'sent' ? { ok: true, data: { state } } : refuse('errors.telegram_unavailable')
}
