// /api/cron/tick — docs/03 §12.7 skeleton: the bearer is checked before any work; P1 runs only the keep-alive.
import { createAdminClient } from '@/lib/supabase/admin'

export const maxDuration = 300

async function tick(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ ok: false }, { status: 401 })
  }
  let keepalive: 'ok' | 'failed' = 'failed'
  try {
    const { error } = await createAdminClient().from('schools').select('id').limit(1)
    keepalive = error ? 'failed' : 'ok'
  } catch {
    keepalive = 'failed'
  }
  return Response.json({ ok: keepalive === 'ok', tasks: { keepalive } })
}

// Vercel Cron Jobs send GET; Schedules (P7) POST by default.
export const GET = tick
export const POST = tick
