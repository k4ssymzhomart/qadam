// Certificates of the person who holds them (P5, P7).
import type { Database } from '@/lib/supabase/types'

export type CertificateKind = Database['public']['Enums']['certificate_kind']
/** `?seg=` on /me/certificates */
export const CERTIFICATE_SEGMENTS = ['all', 'volunteering', 'projects', 'hackathons'] as const
export type CertificateSegment = (typeof CERTIFICATE_SEGMENTS)[number]
/** What stands under a segment; an award only under «Все» (P5 §6.2.12) */
export const SEGMENT_KINDS: Record<Exclude<CertificateSegment, 'all'>, readonly CertificateKind[]> = {
  volunteering: ['participation', 'volunteer_hours'],
  projects: ['project_defense'],
  hackathons: ['hackathon'],
}
/** Without a seal `PartnerSeals` shows the name. */
export type CertificatePartner = { name: string; sealUrl: string | null }
/** docs/02 §5.7.6. School and partners as they were on the day of issue. */
export type CertificateItem = {
  id: string
  code: string
  kind: CertificateKind
  revoked: boolean
  title: string
  hours: number | null
  /** «1 место», of an award for the winners of a hackathon */
  place: number | null
  issuedOn: string
  school: string
  /** Whose seals it bears: the school first, although it may have none */
  partners: CertificatePartner[]
}
