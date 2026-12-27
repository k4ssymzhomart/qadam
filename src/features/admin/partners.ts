// What /admin/partners shows (P7-S3). RLS gives the inactive partners to the admin alone.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import { createClient } from '@/lib/supabase/server'
import { PARTNER_FILE, PARTNER_ORDER, type PartnerKind, type PartnerRow } from './partner-rules'

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}
type Names = { name_ru: string; name_kk: string | null; name_en: string | null }
const nameOf = (names: Names, locale: Locale) => names[`name_${locale}`] ?? names.name_ru

export type PartnersPage = {
  partners: PartnerRow[]
  /** The active schools: one switch «На грамотах · {school}» for each */
  schools: { id: string; name: string }[]
  /** For the form of a new partner: the first number behind all others */
  nextOrder: number
}

export async function getPartners(locale: Locale): Promise<PartnersPage> {
  const supabase = await createClient()
  const [partners, schools] = await Promise.all([
    supabase
      .from('partners')
      .select(
        `id, slug, name_ru, name_kk, name_en, kind, website_url, sort_order, is_active, seal_path, logo_path, updated_at,
         school_partners(school_id, on_certificates)`,
      )
      .order('sort_order')
      .order('name_ru'),
    supabase.from('schools').select('id, name_ru, name_kk, name_en').eq('is_active', true).order('name_ru'),
  ])
  check('partners', partners.error ?? schools.error)

  // `v` for a picture that somebody has replaced by hand, under its old name
  const urlOf = (path: string | null, updatedAt: string) =>
    path && `${supabase.storage.from(PARTNER_FILE.bucket).getPublicUrl(path).data.publicUrl}?v=${Date.parse(updatedAt)}`
  const taken = new Set(partners.data!.map((row) => row.sort_order))
  const last = Math.max(PARTNER_ORDER.min - 1, ...taken)
  let free: number = PARTNER_ORDER.min
  while (taken.has(free)) free++

  return {
    partners: partners.data!.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: nameOf(row, locale),
      nameRu: row.name_ru,
      nameKk: row.name_kk ?? '',
      nameEn: row.name_en ?? '',
      kind: row.kind as PartnerKind,
      website: row.website_url ?? '',
      order: row.sort_order,
      isActive: row.is_active,
      sealUrl: urlOf(row.seal_path, row.updated_at),
      logoUrl: urlOf(row.logo_path, row.updated_at),
      onCertificatesOf: row.school_partners.filter((link) => link.on_certificates).map((link) => link.school_id),
    })),
    schools: schools.data!.map((row) => ({ id: row.id, name: nameOf(row, locale) })),
    nextOrder: last < PARTNER_ORDER.max ? last + 1 : free,
  }
}
