// The bot behind the webhook (P7 §5.7). It needs no network to start: its name comes from TELEGRAM_BOT_INFO.
import 'server-only'
import { Bot, HttpError, type BotError } from 'grammy'
import { applyRules } from './api'
import { registerCommands, wordsOf, type BotContext, type TelegramDeps } from './commands'
import { telegramBotInfo } from './config'
import { errorCode } from './send'

/** An error of grammY holds the update with the name of the person: only its code is logged. */
async function apologise({ error, ctx }: BotError<BotContext>): Promise<void> {
  console.error({ scope: 'telegram.bot', code: errorCode(error) })
  if (error instanceof HttpError) return // Telegram does not answer, and its ten seconds are nearly over.
  const text = wordsOf(ctx).telegram('failed', { role: ctx.person?.role ?? 'other' })
  await ctx.reply(text).catch(() => {})
}

/** Throws without TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_INFO. */
export function createBot(deps: TelegramDeps): Bot<BotContext> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const botInfo = telegramBotInfo()
  if (!token || !botInfo) throw new Error('telegram: not configured')
  // Telegram waits ten seconds for the webhook, so nothing here may wait longer.
  const bot = new Bot<BotContext>(token, { botInfo, client: { timeoutSeconds: 8 } })
  applyRules(bot.api, { attempts: 1, seconds: 3 })
  registerCommands(bot.errorBoundary(apologise), deps)
  return bot
}
