// One message, and what became of it (P7 §5.7). The fan-out, the jobs and the bot send through this file, so a failure means the
// same everywhere. Logs hold ids of notifications and codes only: an error of grammY carries the chat, the text and the token.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { GrammyError, HttpError, InlineKeyboard, type Api } from 'grammy'
import { notificationHref } from '@/features/notifications/kinds'
import { getSiteUrl } from '@/lib/site-url'
import type { Database } from '@/lib/supabase/types'

/** The secret-key client: `createAdminClient()` */
export type Db = SupabaseClient<Database>

const TEXT_MAX = 3_500
const CAPTION_MAX = 1_000

/** Never cuts a letter that takes two code units (an emoji in a title) in half. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).replace(/[\ud800-\udbff]$/, '')}…`
}

export type Button = { text: string; url: string }
/** One button per line */
export const keyboard = (buttons: Button[]) =>
  buttons.length > 0
    ? { reply_markup: InlineKeyboard.from(buttons.map((b) => [InlineKeyboard.url(b.text, b.url)])) }
    : {}

/** Plain text: no `parse_mode`, and an address inside a title gets no preview. */
export const textOptions = (buttons: Button[]) => ({
  link_preview_options: { is_disabled: true },
  ...keyboard(buttons),
})
export const messageText = (text: string) => clip(text, TEXT_MAX)
export const captionText = (text: string) => clip(text, CAPTION_MAX)

export async function sendText(api: Api, chatId: number, text: string, buttons: Button[] = []): Promise<void> {
  await api.sendMessage(chatId, messageText(text), textOptions(buttons))
}

/** A page of the app for a button; `src` and `nk` tell it which message was opened (§5.10). */
export function appLink(path: string | null, kind: string): string {
  const url = new URL(notificationHref(path) ?? '/notifications', getSiteUrl())
  url.searchParams.set('src', 'tg')
  url.searchParams.set('nk', kind)
  return url.href
}

/**
 * `status` is what the rows say afterwards; `pending` when the message certainly did not leave, so that the next run may take
 * it. `stop`: no other message will get through now either.
 */
export type Outcome = { status: 'sent' | 'failed' | 'pending'; blocked?: boolean; stop?: boolean }

/** No connection was made at all */
const NEVER_LEFT = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH']

function judge(error: unknown): Outcome & { code: string | number } {
  if (error instanceof GrammyError) {
    const code = error.error_code
    if (code === 403) return { code, status: 'failed', blocked: true }
    // A pause longer than we wait, or a token that Telegram does not know (any more): refused, so it never left.
    if (code === 429 || code === 401 || code === 404) return { code, status: 'pending', stop: true }
    return { code, status: 'failed', stop: code >= 500 }
  }
  if (error instanceof HttpError) {
    const code = (error.error as { code?: string } | undefined)?.code
    return code && NEVER_LEFT.includes(code)
      ? { code, status: 'pending', stop: true }
      : { code: 'no_answer', status: 'failed', stop: true }
  }
  return { code: 'internal', status: 'failed' }
}

/** What a log may say about an error */
export const errorCode = (error: unknown) => judge(error).code

/** Runs `send` and never throws. `ids`: the notifications that this message stands for. */
export async function attempt(ids: string[], send: () => Promise<unknown>): Promise<Outcome> {
  try {
    await send()
    return { status: 'sent' }
  } catch (error) {
    const { code, ...outcome } = judge(error)
    console.error({ scope: 'telegram.send', code, notifications: ids })
    return outcome
  }
}

/** Books the outcome. A chat that blocked the bot gets nothing more until its owner writes to the bot again. */
export async function book(
  db: Db,
  { userId, chatId, ids }: { userId: string; chatId: number; ids: string[] },
  { status, blocked }: Outcome,
): Promise<void> {
  await mark(db, ids, status)
  if (!blocked) return
  const { error } = await db
    .from('telegram_links')
    .update({ is_blocked: true })
    .eq('user_id', userId)
    .eq('chat_id', chatId) // Another Telegram may have been linked in the meantime.
  if (error) console.error({ scope: 'telegram.blocked', code: error.code })
}

/** Only for rows that this process has claimed. */
export async function mark(db: Db, ids: string[], status: Outcome['status']): Promise<void> {
  if (ids.length === 0) return
  const { error } = await db
    .from('notifications')
    .update({ telegram_status: status, ...(status === 'pending' && { telegram_sent_at: null }) })
    .in('id', ids)
  if (error) console.error({ scope: 'telegram.mark', code: error.code, notifications: ids })
}
