// First-party analytics writer (docs/03 §18.8, P1 §5.6 item 11). The one importer of admin.ts beyond the
// docs/03 §1.3 list: analytics_events is service-role only (Δ1).
import 'server-only'
import { cookies, headers } from 'next/headers'
import { after } from 'next/server'
import { resolveLocale } from '@/i18n/locales'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/lib/supabase/types'
import { buildEventRow, platformFromUserAgent, type TrackContext } from './context'

/** The browser's name and the language in which the app answers it. `null` where nobody has asked: a scheduled task */
async function readRequest(): Promise<Required<Pick<TrackContext, 'userAgent' | 'locale'>>> {
  try {
    const [asked, kept] = await Promise.all([headers(), cookies()])
    const locale = resolveLocale(kept.get('NEXT_LOCALE')?.value, asked.get('accept-language'))
    return { userAgent: asked.get('user-agent'), locale }
  } catch {
    return { userAgent: null, locale: null }
  }
}

export async function track(event: string, props: unknown, ctx: TrackContext = {}): Promise<void> {
  const secret = process.env.ANALYTICS_SECRET
  if (!secret || !process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    if (process.env.NODE_ENV === 'development')
      console.warn(`[analytics] secret key or ANALYTICS_SECRET missing: "${event}" not stored`)
    return
  }
  const row = buildEventRow(event, props, ctx, secret)
  if (!row) return
  // Every event names the kind of device and the language (docs/01 §12.1): those of the request, unless the caller has passed
  // others. Asked here and not in `after()`, where a page may not read headers.
  const request = readRequest()
  after(async () => {
    const asked = await request
    const { userAgent = asked.userAgent, locale = asked.locale } = ctx
    const stored = { ...row.props, platform: platformFromUserAgent(userAgent), ...(locale && { locale }) }
    const { error } = await createAdminClient()
      .from('analytics_events')
      .insert({ ...row, props: stored as { [key: string]: Json | undefined } })
    if (error) console.error(`[analytics] insert failed: ${error.code}`) // never log the payload
  })
}

const HOUR = 3_600_000

/**
 * For errors (P7 §5.10). Next calls `onRequestError` outside of the request, where `after()` throws. So this one writes at
 * once, gives up after two seconds, because the failed request may be waiting for it, and never throws.
 * `perHour`: what anybody can send without an account may not fill the table. It is counted there, because the limits in
 * the memory of an instance (./limit) are gone with it.
 */
export async function trackNow(event: string, props: unknown, ctx: TrackContext = {}, perHour?: number): Promise<void> {
  const secret = process.env.ANALYTICS_SECRET
  if (!secret || !process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return
  try {
    const row = buildEventRow(event, props, ctx, secret)
    if (!row) return
    const signal = AbortSignal.timeout(2000)
    const events = () => createAdminClient().from('analytics_events')
    if (perHour !== undefined) {
      const { count, error } = await events()
        .select('id', { count: 'exact', head: true })
        .eq('event', row.event)
        .gte('created_at', new Date(Date.now() - HOUR).toISOString())
        .abortSignal(signal)
      if (error || count === null || count >= perHour) return
    }
    const { error } = await events()
      .insert({ ...row, props: row.props as { [key: string]: Json | undefined } })
      .abortSignal(signal)
    if (error) console.error(`[analytics] insert failed: ${error.code || 'no answer'}`)
  } catch (error) {
    console.error(`[analytics] not stored: ${error instanceof Error ? error.name : typeof error}`)
  }
}
