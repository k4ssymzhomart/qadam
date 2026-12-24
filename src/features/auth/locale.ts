// After a session appears: a browser without a language choice takes the one saved in the profile (P2 §5.5).
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { isLocale } from '@/i18n/locales'
import type { Database } from '@/lib/supabase/types'

export async function syncLocaleCookie(supabase: SupabaseClient<Database>): Promise<void> {
  try {
    const jar = await cookies()
    if (jar.has('NEXT_LOCALE')) return
    const { data: auth } = await supabase.auth.getClaims()
    const userId = auth?.claims?.sub
    if (!userId) return
    const { data } = await supabase.from('profiles').select('locale').eq('id', userId).maybeSingle()
    // Not httpOnly: the static offline page reads it (docs/03 §11.4).
    if (isLocale(data?.locale))
      jar.set('NEXT_LOCALE', data.locale, { path: '/', maxAge: 31_536_000, sameSite: 'lax', httpOnly: false })
  } catch {
    /* the language never blocks a sign-in */
  }
}
