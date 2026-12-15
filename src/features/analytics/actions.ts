'use server'
// Client-originated analytics (P1 §5.6 item 11, docs/01 §12.1): whitelist + 1 KB cap. Guests send only
// portal_viewed, with no identifier at all; every other client event belongs to a signed-in user and carries the
// common properties (role, school, grade band) like a server event.
import { cookies, headers } from 'next/headers'
import { resolveLocale } from '@/i18n/locales'
import { createClient } from '@/lib/supabase/server'
import type { TrackContext } from './context'
import { isClientEvent } from './events'
import { track } from './track'

const MAX_PAYLOAD = 1024

async function requestContext() {
  const h = await headers()
  const locale = resolveLocale((await cookies()).get('NEXT_LOCALE')?.value, h.get('accept-language'))
  return { locale, userAgent: h.get('user-agent') }
}

type Supabase = Awaited<ReturnType<typeof createClient>>

/** The signed-in caller with their own profile (RLS: a user reads their own row), or null for a guest. */
async function sessionCaller(supabase: Supabase): Promise<TrackContext | null> {
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return null
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, school_id, grade')
    .eq('id', userId)
    .maybeSingle()
  return {
    userId,
    role: profile?.role ?? null,
    schoolId: profile?.school_id ?? null,
    grade: profile?.grade ?? null,
  }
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
  const base = { ...(await requestContext()), standalone: standalone === true }
  if (name === 'portal_viewed') return track(name, props, base) // the guest event: anonymous even when signed in
  const caller = await sessionCaller(await createClient())
  if (!caller) return // docs/01 §12.1: guests send nothing else
  await track(name, props, { ...base, ...caller })
}

/** Once per Almaty day (ActivityPing): one activity_days row via touch_activity(), then app_opened. */
export async function pingActivity(standalone = false): Promise<void> {
  const supabase = await createClient()
  const caller = await sessionCaller(supabase)
  if (!caller) return
  await supabase.rpc('touch_activity')
  await track('app_opened', {}, { ...(await requestContext()), ...caller, standalone: standalone === true })
}
