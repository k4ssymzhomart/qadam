// What Telegram calls for every message to the bot (P7 §5.7). grammY compares the secret before it reads the body. The bot is
// made on the first call, so that a build never needs the token. Nothing is flushed here: Telegram waits ten seconds.
import { webhookCallback } from 'grammy'
import { createBot } from '@/features/telegram/bot'
import { telegramBotInfo } from '@/features/telegram/config'
import { productionDeps } from '@/features/telegram/deps'
import { errorCode } from '@/features/telegram/send'

export const runtime = 'nodejs'
export const maxDuration = 30

let handle: ((req: Request) => Promise<Response>) | undefined

export async function POST(req: Request): Promise<Response> {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!process.env.TELEGRAM_BOT_TOKEN || !telegramBotInfo() || !secret) return new Response(null, { status: 404 })
  handle ??= webhookCallback(createBot(productionDeps()), 'std/http', { secretToken: secret })
  try {
    return await handle(req)
  } catch (error) {
    // The secret was right, so this is Telegram, and it repeats whatever is not answered with 200: the same message would be
    // handled again and again. The error itself holds the update, with the name of the person.
    console.error({ scope: 'telegram.webhook', code: errorCode(error) })
    return new Response(null, { status: 200 })
  }
}
