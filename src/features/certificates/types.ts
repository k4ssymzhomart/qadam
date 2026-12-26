// Certificates of the person who holds them (P5; P7 adds the PDF, the link and the QR).
import type { Database } from '@/lib/supabase/types'

export type CertificateKind = Database['public']['Enums']['certificate_kind']
export type CertificateSegment = 'all' | 'volunteering' | 'projects' | 'hackathons'
/** docs/02 §5.7.6. School and partners as they were on the day of issue. */
export type CertificateItem = {
  id: string
  code: string
  kind: CertificateKind
  revoked: boolean
  title: string
  hours: number | null
  issuedOn: string
  school: string
  partners: string[]
}
