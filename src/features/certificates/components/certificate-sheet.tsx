import { useLocale, useTranslations } from 'next-intl'
import { CertificatePicture } from '@/components/certificates/certificate-card'
import { Glyph } from '@/components/ui/glyph'
import { Notice } from '@/components/ui/notice'
import { Sheet } from '@/components/ui/sheet'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { hoursText } from '@/lib/hours'
import type { SheetState } from '@/lib/use-sheet'
import type { CertificateItem } from '../types'

/** What one certificate confirms (docs/02 §7.15) [F4.1]. The PDF, the link and the QR come with P7. */
export function CertificateSheet({ certificate, sheet }: { certificate: CertificateItem; sheet: SheetState }) {
  const t = useTranslations('certificates')
  const locale = useLocale()
  const { code, kind, title, hours, issuedOn, school, partners, revoked } = certificate
  const status = revoked ? 'revoked' : 'issued'
  return (
    <Sheet
      {...sheet}
      size="tall"
      width={640}
      reading
      title={t(`sheetTitle.${kind}`)}
      data-testid="certificate-sheet"
      data-id={certificate.id}
    >
      <CertificatePicture certificate={certificate} titleAs="p" />
      <div className="flex flex-col gap-4 pt-5">
        <div className="flex flex-col gap-1">
          <p className="text-heading wrap-anywhere">
            {[title, hours && t('hoursValue', { hours: hoursText(hours, locale) })].filter(Boolean).join(' · ')}
          </p>
          <p className="text-body text-muted">{t('issuedOn', { date: issuedOn })}</p>
        </div>
        {(school || partners.length > 0) && (
          <ul className="flex flex-wrap gap-2" data-testid="certificate-issuers">
            {[school, ...partners].filter(Boolean).map((name, i) => (
              <li key={i} className="flex max-w-full">
                <Tag label={name} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-heading tracking-code tabular-nums">
            <span className="sr-only">{t('code')} </span>
            {code}
          </p>
          <StatusPill kind="certificate_status" status={status} label={t(`status.${status}`)} />
        </div>
        {revoked ? (
          <Notice tone="warning">{t('revokedNote')}</Notice>
        ) : (
          school && (
            <p className="flex items-start gap-1.5 text-label">
              <Glyph name="check-circle" size={20} className="shrink-0 text-violet" />
              <span className="min-w-0 wrap-anywhere">{t('confirmedBy', { school })}</span>
            </p>
          )
        )}
      </div>
    </Sheet>
  )
}
