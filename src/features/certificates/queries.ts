// The reader's own certificates (P5 §6.2.12, P7-S1). The snapshot also holds the legal name of whoever signed: only the
// school, the partners with their seals and the place leave the server.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { fieldsOf, partnersIn, schoolIn } from './snapshot'
import type { CertificateItem } from './types'

type Client = Awaited<ReturnType<typeof createClient>>

async function readMine(supabase: Client, id: string) {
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

function toItem(row: Row, supabase: Client, locale: Locale): CertificateItem {
  const snapshot = fieldsOf(row.snapshot)
  const school = schoolIn(snapshot.school, locale)
  const partners = partnersIn(supabase, snapshot.partners, locale)
  const seal = partners.find(({ name }) => name === school)?.sealUrl ?? null
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    revoked: row.status === 'revoked',
    title: row.title,
    hours: row.hours,
    place: typeof snapshot.place === 'number' ? snapshot.place : null,
    issuedOn: formatDateWithYear(row.issued_at, locale),
    school,
    partners: [{ name: school, sealUrl: seal }, ...partners.filter(({ name }) => name !== school)].filter(
      ({ name }) => name,
    ),
  }
}

/** Newest first, revoked ones too. The segments of the page are cut from it in the browser (`SEGMENT_KINDS`). */
export async function getMyCertificates(viewer: Viewer, locale: Locale): Promise<CertificateItem[]> {
  const supabase = await createClient()
  return (await readMine(supabase, viewer.id)).map((row) => toItem(row, supabase, locale))
}
