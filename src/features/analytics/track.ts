// First-party analytics writer (docs/03 §18.8, P1 §5.6 item 11). The one importer of admin.ts beyond the
// docs/03 §1.3 list: analytics_events is service-role only (Δ1).
import 'server-only'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/lib/supabase/types'
import { buildEventRow, type TrackContext } from './context'

export async function track(event: string, props: unknown, ctx: TrackContext = {}): Promise<void> {
  const secret = process.env.ANALYTICS_SECRET
  if (!secret || !process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    if (process.env.NODE_ENV === 'development')
      console.warn(`[analytics] secret key or ANALYTICS_SECRET missing: "${event}" not stored`)
    return
  }
  const row = buildEventRow(event, props, ctx, secret)
  if (!row) return
  after(async () => {
    const { error } = await createAdminClient()
      .from('analytics_events')
      .insert({ ...row, props: row.props as { [key: string]: Json | undefined } })
    if (error) console.error(`[analytics] insert failed: ${error.code}`) // never log the payload
  })
}
