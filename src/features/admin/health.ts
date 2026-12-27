// What the health card of /admin shows (P7 §6, P7-S20): the numbers of `admin_health()` and what Telegram says about the
// bot's webhook. Raw instants and bytes; the card formats them.
import 'server-only'
import { z } from 'zod'
import { telegramSendingEnabled } from '@/features/telegram/config'
import { createClient } from '@/lib/supabase/server'
import { RETENTION_IN_TICK } from './tick-config'

/** The scheduled tasks in the order of the tick (P7 §5.9). The daily ones have to run every day. */
const TASKS = [
  { task: 'keepalive', daily: true },
  { task: 'telegram_flush', daily: false },
  { task: 'account_deletion', daily: true },
  { task: 'retention', daily: true },
  { task: 'orphans', daily: true },
  { task: 'staff_nudges', daily: true },
  { task: 'evening', daily: true },
  { task: 'reminders_2h', daily: false },
  { task: 'digest', daily: false },
] as const

/** Below these nothing is said (P7 §6). */
const LATE_MS = 26 * 3_600_000
const MANY_ERRORS = 20
const MUCH_STORAGE = 700 * 1024 * 1024

export type HealthTask = (typeof TASKS)[number]['task']
export type Webhook =
  | { state: 'off' } // no bot on this deployment
  | { state: 'unavailable' } // Telegram gave no usable answer within three seconds
  | { state: 'missing' } // there is a bot, but Telegram does not know where to send its messages
  | { state: 'set'; pendingUpdates: number; lastErrorAt: string | null }
export type Health = {
  /** Something below needs a look: a late task, many errors, much storage or a bot without a webhook. */
  warning: boolean
  /** `lastRunAt` null: it has never run. Only daily tasks can be late. */
  jobs: { task: HealthTask; lastRunAt: string | null; late: boolean }[]
  telegram: { linked: number; blocked: number; pending: number; failed24h: number; lastBotActivity: string | null }
  webhook: Webhook
  /** Of the server and of browsers together, in 24 hours */
  errors: { count: number; many: boolean }
  /** Files of works; seals, covers and PDFs are not counted. */
  storage: { bytes: number; much: boolean }
}

const count = z.number().int().nonnegative()
const instant = z.string().refine((at) => !Number.isNaN(Date.parse(at)))
const answer = z.object({
  server_time: instant,
  jobs: z.record(z.string(), instant),
  telegram: z.object({
    linked: count,
    blocked: count,
    pending: count,
    failed_24h: count,
    last_bot_activity: instant.nullable(),
  }),
  errors_24h: count,
  storage_bytes: count,
})
const webhookInfo = z.object({
  ok: z.literal(true),
  result: z.object({
    url: z.string(),
    pending_update_count: count,
    last_error_date: count.max(8.64e12).optional(),
  }),
})

/** Asks Telegram once and waits three seconds at most. The address holds the token: neither it nor an error is logged. */
async function readWebhook(): Promise<Webhook> {
  if (!telegramSendingEnabled()) return { state: 'off' }
  try {
    const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getWebhookInfo`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    })
    const { result } = webhookInfo.parse(await response.json())
    if (!result.url) return { state: 'missing' }
    const failedAt = result.last_error_date
    return {
      state: 'set',
      pendingUpdates: result.pending_update_count,
      lastErrorAt: failedAt ? new Date(failedAt * 1000).toISOString() : null,
    }
  } catch {
    return { state: 'unavailable' }
  }
}

function healthOf(data: z.infer<typeof answer>, webhook: Webhook): Health {
  const now = Date.parse(data.server_time)
  const jobs = TASKS.filter(({ task }) => task !== 'retention' || RETENTION_IN_TICK).map(({ task, daily }) => {
    const lastRunAt = data.jobs[task] ?? null
    return { task, lastRunAt, late: daily && (lastRunAt === null || now - Date.parse(lastRunAt) > LATE_MS) }
  })
  const errors = { count: data.errors_24h, many: data.errors_24h > MANY_ERRORS }
  const storage = { bytes: data.storage_bytes, much: data.storage_bytes >= MUCH_STORAGE }
  return {
    warning: jobs.some((job) => job.late) || errors.many || storage.much || webhook.state === 'missing',
    jobs,
    telegram: {
      linked: data.telegram.linked,
      blocked: data.telegram.blocked,
      pending: data.telegram.pending,
      failed24h: data.telegram.failed_24h,
      lastBotActivity: data.telegram.last_bot_activity,
    },
    webhook,
    errors,
    storage,
  }
}

/**
 * For an admin; the database refuses everybody else. null: the numbers are unavailable, and why is in the log. Takes up to
 * three seconds when Telegram is silent, so the card belongs into a `<Suspense>`.
 */
export async function getHealth(): Promise<Health | null> {
  const { data, error } = await (await createClient()).rpc('admin_health')
  const numbers = answer.safeParse(data)
  if (error || !numbers.success) {
    console.error(`[health] admin_health: ${error ? error.code || 'no answer' : 'unexpected answer'}`)
    return null
  }
  return healthOf(numbers.data, await readWebhook())
}
