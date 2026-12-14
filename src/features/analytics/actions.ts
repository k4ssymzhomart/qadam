'use server'
// Client-originated analytics (P1 §5.6 item 11). trackClientEvent is anonymous by design: whitelist + 1 KB cap.
import { cookies, headers } from 'next/headers'
import { resolveLocale } from '@/i18n/locales'
import { createClient } from '@/lib/supabase/server'
import { isClientEvent } from './events'
import { track } from './track'

const MAX_PAYLOAD = 1024

async function requestContext() {
  const h = await headers()
  const locale = resolveLocale((await cookies()).get('NEXT_LOCALE')?.value, h.get('accept-language'))
  return { locale, userAgent: h.get('user-agent') }
}

export async function trackClientEvent(name: string, props: unknown, standalone: boolean): Promise<void> {
  if (typeof name !== 'string' || !isClientEvent(name) || name === 'app_opened') return // app_opened: pingActivity
  let size = Infinity
  try {
    size = JSON.stringify(props ?? {}).length
  } catch {
    return
  }
  if (size > MAX_PAYLOAD) return
  await track(name, props, { ...(await requestContext()), standalone: standalone === true })
}

/** Once per Almaty day (ActivityPing): one activity_days row via touch_activity(), then app_opened. */
export async function pingActivity(standalone = false): Promise<void> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return
  await supabase.rpc('touch_activity')
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, school_id, grade')
    .eq('id', userId)
    .maybeSingle()
  await track(
    'app_opened',
    {},
    {
      ...(await requestContext()),
      userId,
      role: profile?.role ?? null,
      schoolId: profile?.school_id ?? null,
      grade: profile?.grade ?? null,
      standalone: standalone === true,
    },
  )
}
