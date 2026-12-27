// The words of a certificate (P7 §5.8, docs/01 §7.4), made from its row and from the snapshot of the day it was issued. The
// row passes through a shape that names its fields: an id, a contact or a mark that comes along stays behind (R6, N6).
import 'server-only'
import type { useTranslations } from 'next-intl'
import { z } from 'zod'
import type { Locale } from '@/i18n/locales'
import { formatDateWithYear } from '@/lib/dates'
import { Constants } from '@/lib/supabase/types'
import type { CertificatePdfInput } from './certificate'

const text = z.string().nullish()
/** `private.issue_certificate` writes the snapshot; «place» and «defended_on» are only there for some kinds. */
const certificateShape = z.object({
  code: z.string(),
  kind: z.enum(Constants.public.Enums.certificate_kind),
  title: z.string(),
  recipient_name: z.string(),
  hours: z.number().nullable(),
  issued_at: z.string(),
  snapshot: z.object({
    school: z.object({ ru: text, kk: text, en: text }).nullish(),
    partners: z.array(z.object({ seal_path: text })).nullish(),
    signatory: z.object({ name: text, title: text }).nullish(),
    place: z.number().nullish(),
    defended_on: z.iso.date().nullish(),
  }),
})

type Reader = {
  lang: Locale
  /** Without a slash at the end */
  siteUrl: string
  /** Reads every namespace, in `lang` */
  t: ReturnType<typeof useTranslations<never>>
}
/** Everything that `renderCertificatePdf` draws, but of the seals only their paths in the bucket `partner-assets` */
export type CertificateWords = Omit<CertificatePdfInput, 'seals'> & { sealPaths: string[] }

export function certificateWords(row: unknown, { lang, siteUrl, t }: Reader): CertificateWords {
  const { code, kind, title, hours, issued_at, recipient_name, snapshot } = certificateShape.parse(row)
  const { partners, signatory, place, defended_on } = snapshot
  const school = snapshot.school?.[lang] || snapshot.school?.ru || ''
  const verifyUrl = `${siteUrl}/verify/${code}`
  return {
    lang,
    code,
    verifyUrl,
    school,
    kind: t(`certificates.pdf.kind.${kind}`),
    lead: t('certificates.pdf.lead'),
    recipientName: recipient_name,
    place: kind === 'award' && place ? t('certificates.place', { place }) : null,
    body: t(`certificates.pdf.body.${kind}`, { title, hours: hours ?? 0 }),
    date:
      kind === 'project_defense' && defended_on
        ? t('certificates.pdf.defendedOn', { date: formatDateWithYear(defended_on, lang) })
        : t('certificates.pdf.date', { date: formatDateWithYear(issued_at, lang) }),
    confirmedBy: school && t('certificates.confirmedBy', { school }),
    signatory: { name: signatory?.name ?? '', title: signatory?.title ?? '' },
    // As people type it: without «https://» it also stays on one line.
    verify: t('certificates.pdf.verifyAt', { url: verifyUrl.replace(/^https?:\/\//, '') }),
    sealPaths: (partners ?? []).flatMap(({ seal_path }) => seal_path || []).slice(0, 4),
  }
}
