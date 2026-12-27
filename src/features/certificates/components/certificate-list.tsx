'use client'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { CERTIFICATE_GRID, CertificateCard } from '@/components/certificates/certificate-card'
import { EmptyState } from '@/components/ui/empty-state'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useSheet } from '@/lib/use-sheet'
import { CERTIFICATE_SEGMENTS, SEGMENT_KINDS, type CertificateItem } from '../types'
import { CertificateSheet } from './certificate-sheet'

const PANEL = 'certificates-panel'

/** The cards of /me/certificates (docs/02 §7.15) [F4.1]. All of them come with the page; a segment only shows some. */
export function CertificateList({ certificates }: { certificates: CertificateItem[] }) {
  const t = useTranslations('certificates')
  const asked = useSearchParams().get('seg')
  const segment = CERTIFICATE_SEGMENTS.find((one) => one === asked) ?? 'all'
  const { value: openedId, show, sheet } = useSheet<string>()
  const opened = certificates.find(({ id }) => id === openedId) // as the list knows it now, also once it is revoked
  const shown = segment === 'all' ? certificates : certificates.filter((c) => SEGMENT_KINDS[segment].includes(c.kind))
  const label = {
    all: t('seg.all'),
    volunteering: t('seg.volunteer'),
    projects: t('seg.projects'),
    hackathons: t('seg.hackathons'),
  }
  return (
    <>
      <SegmentedControl
        semantics="tabs"
        panelId={PANEL}
        aria-label={t('title')}
        value={segment}
        onChange={(next) =>
          window.history.replaceState(null, '', next === 'all' ? window.location.pathname : `?seg=${next}`)
        }
        options={CERTIFICATE_SEGMENTS.map((value) => ({
          value,
          label: label[value],
          testId: `certificates-segment-${value}`,
        }))}
        className="lg:max-w-reading lg:bg-white"
      />
      <div role="tabpanel" id={PANEL} aria-labelledby={`${PANEL}-tab-${segment}`} className="pt-6">
        {shown.length === 0 ? (
          <EmptyState size="section" art="rosette" title={t('segEmpty')} data-testid="certificates-segment-empty" />
        ) : (
          <ul className={CERTIFICATE_GRID} data-testid="certificates-list">
            {shown.map((certificate) => (
              <CertificateCard
                key={certificate.id}
                as="li"
                titleAs="h2"
                certificate={certificate}
                onOpen={() => show(certificate.id)}
              />
            ))}
          </ul>
        )}
      </div>
      {opened && <CertificateSheet certificate={opened} sheet={sheet} />}
    </>
  )
}
