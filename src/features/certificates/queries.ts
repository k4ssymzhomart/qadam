// The reader's own certificates (P5 §6.2.12). The PDF, the link and the public page come in P7. The snapshot also holds the
// legal name of whoever signed: only the school and the names of the partners leave the server.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'
import type { CertificateItem } from './types'

async function readMine(id: string) {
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
}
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

/** Newest first, revoked ones too. The segments of the page are cut from it in the browser (`SEGMENT_KINDS`). */
export async function getMyCertificates(viewer: Viewer, locale: Locale): Promise<CertificateItem[]> {
  return (await readMine(viewer.id)).map((row) => toItem(row, locale))
}
