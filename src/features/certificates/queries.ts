// The reader's own certificates (P3 §6 `/me/certificates`). The PDF and the public page come in P7.
import 'server-only'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear, formatNumber } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'

export type MyCertificate = {
  id: string
  /** `QDM-XXXX-XXXX` */
  code: string
  kind: Database['public']['Enums']['certificate_kind']
  title: string
  /** «19 декабря 2026 г.» */
  dateLabel: string
  hoursLabel: string | null
  revoked: boolean
}

export async function getMyCertificates(viewer: Viewer, locale: Locale): Promise<MyCertificate[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('certificates')
    .select('id, code, kind, title, issued_at, hours, status')
    // Staff may read those of the whole school.
    .eq('recipient_id', viewer.id)
    .order('issued_at', { ascending: false })
    .order('id')
    .limit(1000)
  if (error) throw new Error(`certificates: ${error.code}`)
  return data.map((c) => ({
    id: c.id,
    code: c.code,
    kind: c.kind,
    title: c.title,
    dateLabel: formatDateWithYear(c.issued_at, locale),
    hoursLabel: c.hours ? formatNumber(c.hours, locale) : null,
    revoked: c.status === 'revoked',
  }))
}
