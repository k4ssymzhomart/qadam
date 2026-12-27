import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { createClient } from '@/lib/supabase/server'
import { logFailure } from './log'
import type { SchoolPartner } from './types'

/** The partners of the school that gives the coupons, in its own order. A page opens without their seals too. */
export async function getSchoolPartners(
  supabase: Awaited<ReturnType<typeof createClient>>,
  schoolId: string,
  locale: Locale,
): Promise<SchoolPartner[]> {
  const { data, error } = await supabase
    .from('school_partners')
    .select('partners!inner(name_ru, name_kk, name_en, seal_path)')
    .eq('school_id', schoolId)
    .eq('partners.is_active', true)
    .order('sort_order')
  if (error) logFailure('partners', error)
  return (data ?? []).map(({ partners: row }) => ({
    name: row[`name_${locale}`] ?? row.name_ru,
    sealUrl: row.seal_path && supabase.storage.from('partner-assets').getPublicUrl(row.seal_path).data.publicUrl,
  }))
}
