// /api/cron/tick (docs/03 §12.7, P7 §5.9): the scheduler of vercel.json calls it every 15 minutes, two daily crons are the
// safety net. Who may run at all is decided here; what runs, in src/features/jobs/tick.ts.
import { createHash, timingSafeEqual } from 'node:crypto'
import { recordServerError } from '@/features/analytics/errors'
import { runTick } from '@/features/jobs/tick'
import { telegramApi } from '@/features/telegram/api'
import { telegramSendingEnabled } from '@/features/telegram/config'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const maxDuration = 300

const digest = (text: string) => createHash('sha256').update(text).digest()

/** Compared in constant time; two digests always have the same length. Without a secret nobody gets in. */
function isScheduler(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  const sent = request.headers.get('authorization')
  return Boolean(secret && sent) && timingSafeEqual(digest(sent!), digest(`Bearer ${secret}`))
}

async function tick(request: Request): Promise<Response> {
  if (!isScheduler(request)) return Response.json({ ok: false }, { status: 401 })
  const result = await runTick({ db: createAdminClient(), api: telegramSendingEnabled() ? telegramApi() : null })
  const ok = result.failed.length === 0
  // Nobody reads this answer: a failure is counted on /admin (P7-S20), and a 500 stands out in the execution history of
  // Vercel, which does not repeat the call.
  if (!ok) await recordServerError(null, { routePath: '/api/cron/tick/route', routeType: 'route' })
  return Response.json({ ok, ...result }, { status: ok ? 200 : 500 })
}

// Cron Jobs send GET, Schedules POST unless vercel.json says otherwise.
export const GET = tick
export const POST = tick
