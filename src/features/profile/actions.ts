'use server'
// What people change about themselves: the language (docs/03 §10.5) and the profile fields (P2 §5.5).
import { refresh } from 'next/cache'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { locales } from '@/i18n/locales'
import { requireUserId } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { AvatarInput, LegalNameInput, SkillsInput, TeacherCardInput } from './schemas'

const SetLocaleInput = z.enum(locales)

/** The URL never changes: the cookie decides the language. */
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

type Tables = Database['public']['Tables']
const invalid = (error: z.ZodError): ActionResult => ({
  ok: false,
  error: { key: 'errors.invalid_input', field: error.issues[0]?.path[0]?.toString() },
})

async function saveProfile(values: Tables['profiles']['Update']): Promise<ActionResult> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('profiles')
    .update(values)
    .eq('id', await requireUserId(supabase))
  if (error) return { ok: false, error: dbError(error) }
  refresh()
  return { ok: true, data: undefined }
}

/** `null` goes back to the initials. */
export async function updateAvatarPreset(input: unknown): Promise<ActionResult> {
  const parsed = AvatarInput.safeParse(input)
  return parsed.success ? saveProfile({ avatar_preset: parsed.data.preset }) : invalid(parsed.error)
}

export async function updateSkills(input: unknown): Promise<ActionResult> {
  const parsed = SkillsInput.safeParse(input)
  return parsed.success ? saveProfile({ skills: parsed.data.skills }) : invalid(parsed.error)
}

export async function updateTeacherCard(input: unknown): Promise<ActionResult> {
  const parsed = TeacherCardInput.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { displayName, staffTitle, subjects } = parsed.data
  return saveProfile({ display_name: displayName, staff_title: staffTitle, subjects })
}

/** The legal name: school staff see it, and the database derives a student's display name from it. */
export async function updateLegalName(input: unknown): Promise<ActionResult> {
  const parsed = LegalNameInput.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  const { firstName, lastName, patronymic } = parsed.data
  const supabase = await createClient()
  const { error } = await supabase
    .from('profile_private')
    .update({ first_name: firstName, last_name: lastName, patronymic })
    .eq('user_id', await requireUserId(supabase))
  if (error) return { ok: false, error: dbError(error) }
  refresh()
  return { ok: true, data: undefined }
}
