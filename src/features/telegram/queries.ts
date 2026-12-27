// What the settings and the other places with «Связать Telegram» need to know. RLS shows everybody their own link only.
import 'server-only'
import { cache } from 'react'
import type { Viewer } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { telegramBot } from './config'
import { isMutableKind } from './groups'
import type { NotificationPrefs, TelegramLink, TelegramOffer } from './types'

export type TelegramState = {
  /** null: this deployment has no bot, and nothing about Telegram is shown */
  bot: { username: string } | null
  link: TelegramLink | null
}

/** Read once per request. Without a bot nothing is asked. */
export const getTelegramState = cache(async (viewer: Viewer): Promise<TelegramState> => {
  const bot = telegramBot()
  if (!bot) return { bot: null, link: null }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('telegram_links')
    .select('username, is_blocked')
    .eq('user_id', viewer.id)
    .maybeSingle()
  if (error) throw new Error(`telegram link: ${error.code}`)
  return { bot, link: data && { username: data.username, blocked: data.is_blocked } }
})

/** For pages where Telegram is an extra: null hides it, without a bot and when the question failed. The page stays. */
export async function getTelegramOffer(viewer: Viewer): Promise<TelegramOffer> {
  const { bot, link } = await getTelegramState(viewer).catch((error: Error) => {
    console.error({ scope: 'telegram.offer', message: error.message })
    return { bot: null, link: null }
  })
  return bot && { bot: bot.username, linked: link !== null }
}

export async function getNotificationPrefs(viewer: Viewer): Promise<NotificationPrefs> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profile_private')
    .select('notification_prefs')
    .eq('user_id', viewer.id)
    .maybeSingle()
  if (error) throw new Error(`notification prefs: ${error.code}`)
  const prefs = (data?.notification_prefs ?? {}) as { telegram?: unknown; telegram_muted?: unknown }
  return {
    telegram: prefs.telegram !== false,
    muted: Array.isArray(prefs.telegram_muted) ? prefs.telegram_muted.filter(isMutableKind) : [],
  }
}
