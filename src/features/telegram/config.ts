// What this deployment knows about its bot (P7 §5.7). A laptop and most previews have no TELEGRAM_* variables: links to the bot
// are hidden then, nothing is claimed or sent, and the webhook does not exist.
import 'server-only'
import type { BotFullInfo } from 'grammy/types'

type BotInfo = BotFullInfo & { username: string }

/** The answer of `getMe()` that the owner copied into TELEGRAM_BOT_INFO; null for nothing, a typo or the template's value */
export function telegramBotInfo(): BotInfo | null {
  try {
    const info = JSON.parse(process.env.TELEGRAM_BOT_INFO ?? '') as Partial<BotInfo> | null
    const complete = typeof info?.id === 'number' && info.is_bot === true && typeof info.first_name === 'string'
    if (!complete || !/^\w{5,32}$/.test(info.username ?? '') || info.username === 'replace_me_bot') return null
    return info as BotInfo
  } catch {
    return null
  }
}

/** For every link to the bot; null hides them. */
export function telegramBot(): { username: string } | null {
  const info = telegramBotInfo()
  return info && { username: info.username }
}

/**
 * Claiming marks rows as sent, so nobody claims before asking this. A token has a known form: the template's value and the short
 * one of the browser tests count as none, and no request ever leaves with them.
 */
export const telegramSendingEnabled = (): boolean => /^\d+:[\w-]{30,}$/.test(process.env.TELEGRAM_BOT_TOKEN ?? '')
