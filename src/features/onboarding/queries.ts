import 'server-only'
import type { Locale } from '@/i18n/locales'
import { createClient } from '@/lib/supabase/server'
import type { School } from './components/types'

/** Schools a person can choose, named in `locale` (Russian when a translation is missing). */
export async function getActiveSchools(locale: Locale): Promise<School[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('schools')
    .select('id, slug, name_ru, name_kk, name_en, city')
    .eq('is_active', true)
    .order('name_ru')
  if (error) throw new Error(`schools: ${error.code}`)
  return data.map((s) => ({ id: s.id, slug: s.slug, name: s[`name_${locale}`] ?? s.name_ru, city: s.city }))
}
