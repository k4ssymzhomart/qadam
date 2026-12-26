// The reader's own certificates (P5 §6.2.12). The PDF, the link and the public page come in P7. The snapshot also holds the
// legal name of whoever signed: only the school and the names of the partners leave the server.
import 'server-only'
import { cache } from 'react'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear, formatNumber } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'
import type { CertificateItem, CertificateKind, CertificateSegment } from './types'

/** `award` stands only under «Все» (P5 §6.2.12). */
const SEGMENTS: Record<Exclude<CertificateSegment, 'all'>, readonly CertificateKind[]> = {
  volunteering: ['participation', 'volunteer_hours'],
  projects: ['project_defense'],
  hackathons: ['hackathon'],
}

/** Once per request: a page that shows a segment also asks whether there is any certificate at all. */
const readMine = cache(async (id: string) => {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('certificates')
    .select('id, code, kind, status, title, hours, issued_at, snapshot')
    // Staff may read those of the whole school.
    .eq('recipient_id', id)
    .order('issued_at', { ascending: false })
    .order('id')
    .limit(1000)
  if (error) throw new Error(`certificates: ${error.code}`)
  return data
})
type Row = Awaited<ReturnType<typeof readMine>>[number]

type Names = { [name: string]: Json | undefined }
const isNames = (value: Json | undefined): value is Names =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
/** `private.issue_certificate` writes «ru, kk, en» for the school and «name_ru, …» for a partner; Russian is always there. */
const nameIn = (names: Json | undefined, prefix: '' | 'name_', locale: Locale): string => {
  if (!isNames(names)) return ''
  const name = names[`${prefix}${locale}`] || names[`${prefix}ru`]
  return typeof name === 'string' ? name : ''
}

function toItem(row: Row, locale: Locale): CertificateItem {
  const snapshot = isNames(row.snapshot) ? row.snapshot : {}
  const partners = Array.isArray(snapshot.partners) ? snapshot.partners : []
  const school = nameIn(snapshot.school, '', locale)
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    revoked: row.status === 'revoked',
    title: row.title,
    hours: row.hours,
    issuedOn: formatDateWithYear(row.issued_at, locale),
    school,
    // The school stands among the partners as well, for its seal.
    partners: partners.map((partner) => nameIn(partner, 'name_', locale)).filter((name) => name && name !== school),
  }
}

/** The plain list of phase 3 */
export type MyCertificate = {
  id: string
  /** `QDM-XXXX-XXXX` */
  code: string
  kind: CertificateKind
  title: string
  /** «19 декабря 2026 г.» */
  dateLabel: string
  hoursLabel: string | null
  revoked: boolean
}

/** Newest first, revoked ones too. `getMyCertificates(viewer, 'all', locale)` next to a segment costs no second query. */
export async function getMyCertificates(
  viewer: Viewer,
  segment: CertificateSegment,
  locale: Locale,
): Promise<CertificateItem[]>
/** The call of phase 3's page. Whoever puts the cards on /me/certificates removes it, together with `MyCertificate`. */
export async function getMyCertificates(viewer: Viewer, locale: Locale): Promise<MyCertificate[]>
export async function getMyCertificates(
  viewer: Viewer,
  second: CertificateSegment | Locale,
  third?: Locale,
): Promise<CertificateItem[] | MyCertificate[]> {
  const rows = await readMine(viewer.id)
  if (third) {
    const kinds = second === 'all' ? null : SEGMENTS[second as keyof typeof SEGMENTS]
    return rows.filter((row) => !kinds || kinds.includes(row.kind)).map((row) => toItem(row, third))
  }
  const locale = second as Locale
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    kind: row.kind,
    title: row.title,
    dateLabel: formatDateWithYear(row.issued_at, locale),
    hoursLabel: row.hours ? formatNumber(row.hours, locale) : null,
    revoked: row.status === 'revoked',
  }))
}
