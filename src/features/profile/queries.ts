// The caller's own profile for /me and /me/settings; RLS returns nobody else's private row.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'

export async function getMyProfile(viewer: Viewer, locale: Locale) {
  const supabase = await createClient()
  const [profile, own] = await Promise.all([
    supabase
      .from('profiles')
      .select('skills, subjects, staff_title, committee_visible, schools(name_ru, name_kk, name_en)')
      .eq('id', viewer.id)
      .maybeSingle(),
    supabase
      .from('profile_private')
      .select(
        'first_name, last_name, patronymic, pseudonym, author_display_default, guardian_consent_at, school_admin_requested_at',
      )
      .eq('user_id', viewer.id)
      .maybeSingle(),
  ])
  const error = profile.error ?? own.error
  if (error) throw new Error(`profile: ${error.code}`)
  const p = profile.data
  const o = own.data
  return {
    school: p?.schools ? (p.schools[`name_${locale}`] ?? p.schools.name_ru) : null,
    skills: p?.skills ?? [],
    subjects: p?.subjects ?? [],
    staffTitle: p?.staff_title ?? '',
    committeeVisible: p?.committee_visible ?? false,
    firstName: o?.first_name ?? '',
    lastName: o?.last_name ?? '',
    patronymic: o?.patronymic ?? '',
    pseudonym: o?.pseudonym ?? '',
    signature: o?.author_display_default ?? ('pseudonym' as const),
    consentDate: o?.guardian_consent_at ? formatDateWithYear(o.guardian_consent_at, locale) : null,
    deputyRequested: Boolean(o?.school_admin_requested_at),
  }
}
export type MyProfile = Awaited<ReturnType<typeof getMyProfile>>
