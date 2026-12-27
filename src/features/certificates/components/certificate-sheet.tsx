import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import { CertificateActions } from '@/components/certificates/certificate-actions'
import { CertificatePicture } from '@/components/certificates/certificate-card'
import { Glyph } from '@/components/ui/glyph'
import { Notice } from '@/components/ui/notice'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { Sheet } from '@/components/ui/sheet'
import { StatusPill } from '@/components/ui/status-pill'
import { hoursText } from '@/lib/hours'
import type { SheetState } from '@/lib/use-sheet'
import type { CertificateItem } from '../types'

/**
 * What one certificate confirms, and the file, the link and the QR of a valid one (docs/02 §7.15) [F4.1, F4.2, F4.3]. A
 * revoked one confirms nothing, so there is nothing to pass on.
 */
export function CertificateSheet({ certificate, sheet }: { certificate: CertificateItem; sheet: SheetState }) {
  const t = useTranslations('certificates')
  const locale = useLocale()
  const { code, kind, title, hours, place, issuedOn, school, partners, revoked } = certificate
  const about = [title, hours && t('hoursValue', { hours: hoursText(hours, locale) }), place && t('place', { place })]
  const facts = useRef<HTMLDivElement>(null)
  // Revoked while it stands open: the buttons have gone, and the keyboard goes on from what is read
  useEffect(() => {
    if (revoked && document.activeElement === document.body)
      facts.current?.closest<HTMLElement>('[role="region"]')?.focus({ preventScroll: true })
  }, [revoked])
  return (
    <Sheet
      {...sheet}
      size="tall"
      width={640}
      reading
      title={t(`sheetTitle.${kind}`)}
      footer={!revoked && <CertificateActions code={code} />}
      data-testid="certificate-sheet"
      data-id={certificate.id}
    >
      <CertificatePicture certificate={certificate} titleAs="p" />
      <div ref={facts} className="flex flex-col gap-4 pt-5">
        <div className="flex flex-col gap-1">
          <p className="text-heading wrap-anywhere">{about.filter(Boolean).join(' · ')}</p>
          <p className="text-body text-muted">{t('issuedOn', { date: issuedOn })}</p>
        </div>
        <PartnerSeals partners={partners} data-testid="certificate-issuers" />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-heading tracking-code tabular-nums">
            <span className="sr-only">{t('code')} </span>
            {code}
          </p>
          <StatusPill
            kind="certificate_status"
            status={revoked ? 'revoked' : 'issued'}
            label={revoked ? t('revokedPill') : t('status.issued')}
          />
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
