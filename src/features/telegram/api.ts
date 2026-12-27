// The one client of the Bot API (P7 §5.7). Everything that talks to Telegram gets its rules here.
import 'server-only'
import { autoRetry } from '@grammyjs/auto-retry'
import { Api, type Transformer } from 'grammy'
import { telegramSendingEnabled } from './config'

/** The template's token and the one of the browser tests never leave this machine. */
const onlyWithToken: Transformer = (prev, method, payload, signal) =>
  telegramSendingEnabled()
    ? prev(method, payload, signal)
    : Promise.resolve({ ok: false, error_code: 401, description: 'No token' })

/**
 * When Telegram asks for a pause, we wait and try again. A lost answer and an error of its servers are not repeated: the
 * message may have arrived, and nobody gets it twice.
 */
export function applyRules(api: Pick<Api, 'config'>, pauses: { attempts: number; seconds: number }): void {
  api.config.use(
    autoRetry({
      maxRetryAttempts: pauses.attempts,
      maxDelaySeconds: pauses.seconds,
      rethrowHttpErrors: true,
      rethrowInternalServerErrors: true,
    }),
    onlyWithToken,
  )
}

let shared: Api | undefined
/** For the fan-out and the jobs. Ask `telegramSendingEnabled()` first. */
export function telegramApi(): Api {
  const token = process.env.TELEGRAM_BOT_TOKEN ?? ''
  if (shared?.token !== token) {
    shared = new Api(token, { timeoutSeconds: 15 }) // grammY itself would wait 500
    applyRules(shared, { attempts: 3, seconds: 10 })
  }
  return shared
}
