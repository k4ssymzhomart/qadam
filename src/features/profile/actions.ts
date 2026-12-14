'use server'
// docs/03 §10.5 + P1 §5.6 item 9: the language switcher's Server Action. The URL never changes.
import { refresh } from 'next/cache'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { locales } from '@/i18n/locales'
import type { ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'

const SetLocaleInput = z.enum(locales)

export async function setLocale(input: string): Promise<ActionResult> {
  const parsed = SetLocaleInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invalid_input' } }
  const locale = parsed.data

  // Not httpOnly: the static offline page reads it (docs/03 §11.4).
  ;(await cookies()).set('NEXT_LOCALE', locale, { path: '/', maxAge: 31_536_000, sameSite: 'lax', httpOnly: false })

  // Signed in: keep profiles.locale in step (Telegram, PDFs, the digest). Errors are ignored on purpose.
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.getClaims()
    const userId = data?.claims?.sub
    if (userId) await supabase.from('profiles').update({ locale }).eq('id', userId)
  } catch {
    /* no Supabase configured or no session: the cookie alone decides */
  }

  refresh()
  return { ok: true, data: undefined }
}
