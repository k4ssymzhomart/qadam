import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { Art } from '@/components/ui/art'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { StatusPill } from '@/components/ui/status-pill'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { assertArtOnViolet, type ArtName } from '@/config/art'
import type { CertificateItem, CertificateKind } from '@/features/certificates/types'
import { cn } from '@/lib/cn'

/** docs/02 §4.6 */
export const CERTIFICATE_ART: Record<CertificateKind, ArtName> = {
  participation: 'medal-check',
  volunteer_hours: 'medal-heart',
  project_defense: 'medal-star',
  hackathon: 'trophy',
  award: 'rosette',
}

/** Two columns on a phone, one with very large text, four from 1200 px (docs/02 §7.15) */
export const CERTIFICATE_GRID =
  'grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.25rem),1fr))] gap-x-3 gap-y-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-8'

const ART = 64

type CertificatePictureProps = {
  certificate: Pick<CertificateItem, 'kind' | 'title' | 'issuedOn'>
  /** `p` where the title stands next to it as well (the sheet) */
  titleAs?: 'h2' | 'h3' | 'p'
  titleId?: string
  /** One of many: a title of two lines, three where it is narrow */
  short?: boolean
  className?: string
}

/** The violet picture of a certificate, 4:3; on a small one with a long title it grows (docs/02 §5.7.6). */
export function CertificatePicture({
  certificate: { kind, title, issuedOn },
  titleAs: Title = 'h3',
  titleId,
  short = false,
  className,
}: CertificatePictureProps) {
  const t = useTranslations('certificates')
  assertArtOnViolet(CERTIFICATE_ART[kind], ART)
  return (
    <div
      data-surface="violet"
      // No overflow here: `hidden` would keep the picture at its ratio, and with `clip` Safari makes it 64 px too tall
      className={cn(
        '@container relative isolate flex aspect-4/3 flex-col gap-2 rounded-option bg-violet p-4 text-white',
        className,
      )}
    >
      {/* Its quiet part begins under the medal at any height: in px, because the medal does not grow with the text */}
      <RepsPattern scale="sm" quiet="bottom" className="bottom-auto h-[128px] rounded-option" />
      <Art name={CERTIFICATE_ART[kind]} size={ART} className="self-end" />
      <div className="mt-auto flex flex-col gap-0.5 @max-[14rem]:hyphens-auto">
        <p className="text-small-strong wrap-anywhere">{t(`kind.${kind}`)}</p>
        <Title
          id={titleId}
          className={cn('text-body-strong text-wrap wrap-anywhere', short && 'line-clamp-2 @max-[9.5rem]:line-clamp-3')}
        >
          {title}
        </Title>
        <p className="text-small">{issuedOn}</p>
      </div>
    </div>
  )
}

type CertificateCardProps = {
  certificate: CertificateItem
  /** Client callers: the whole card opens the details */
  onOpen?: () => void
  titleAs?: 'h2' | 'h3'
  /** `li` inside a list */
  as?: 'div' | 'li'
}

/** One certificate of its owner (docs/02 §5.7.6) [F4.1]: the picture, then the code with the tick, or «Отозван». */
export function CertificateCard({ certificate, onOpen, titleAs, as }: CertificateCardProps) {
  const t = useTranslations('certificates')
  const titleId = useId()
  const { id, code, revoked } = certificate

  const card = (
    <article
      data-testid="certificate-card"
      data-id={id}
      className={cn(
        'group/certificate relative flex h-full flex-col gap-2.5',
        onOpen && 'transition-[scale] duration-(--dur-fast) ease-standard motion-safe:has-[button:active]:scale-[.99]',
      )}
    >
      {/* grow: in a row the codes stand level under pictures of one height */}
      <CertificatePicture
        certificate={certificate}
        titleAs={titleAs}
        titleId={titleId}
        short
        className={cn(
          'grow transition-colors duration-(--dur-fast)',
          onOpen && 'group-hover/certificate:bg-violet-press',
        )}
      />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-small-strong tracking-code tabular-nums">{code}</p>
        {revoked ? (
          <StatusPill kind="certificate_status" status="revoked" label={t('status.revoked')} />
        ) : (
          <VerifiedBadge size={16} />
        )}
      </div>
      {onOpen && (
        // Over the card and not around it: a heading has no place inside a button
        <button
          type="button"
          aria-haspopup="dialog"
          aria-labelledby={titleId}
          onClick={onOpen}
          className="absolute inset-0 rounded-option"
        />
      )}
    </article>
  )
  return as === 'li' ? <li>{card}</li> : card
}
