import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { ListRow } from '@/components/ui/list-row'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { StatusPill } from '@/components/ui/status-pill'
import type { ArtName } from '@/config/art'
import type { VerifyView } from '@/features/certificates/staff-types'
import { cn } from '@/lib/cn'

/** The picture of each answer (docs/02 §7.16) */
export const VERIFY_ART: Record<VerifyView['status'], ArtName> = {
  valid: 'medal-check',
  revoked: 'lock',
  not_found: 'cloud',
  rate_limited: 'hourglass',
  error: 'lifering',
}

const LONG_TITLE = 60
/** Text at 200 % on a phone: the longest words fit no line (as in the other titles) */
const WORDS = 'wrap-anywhere @max-[16rem]:hyphens-auto'

type VerifyResultProps = {
  view: VerifyView
  /** h1 on /verify/[code]; h3 in the committee's sheet, which has its own title, so the words are smaller there */
  headingLevel?: 'h1' | 'h3'
  /** What can be done next: another code, the same one with a letter corrected, the question once more */
  children?: ReactNode
}

/**
 * What the check of a certificate says (docs/02 §7.16) [F4.3]: the answer first, then what was confirmed, by whom and when.
 * The same words for a stranger and for the committee; `VerifyView` has no surname that could get in here (P7-S2).
 */
export function VerifyResult({ view, headingLevel: Heading = 'h1', children }: VerifyResultProps) {
  const t = useTranslations('verify')
  const tErrors = useTranslations('errors')
  const locale = useLocale()
  const answered = view.status === 'valid' || view.status === 'revoked'
  const title = cn(Heading === 'h1' ? 'text-title' : 'text-heading', WORDS)
  return (
    <div data-testid="verify-result" data-status={view.status} className="@container flex flex-col gap-6">
      {view.status === 'valid' && <Valid view={view} heading={Heading} />}
      {view.status === 'revoked' && (
        <>
          <div className="flex flex-col gap-3">
            <Heading className="flex">
              <StatusPill kind="certificate_status" status="revoked" size="md" label={t('revoked')} />
            </Heading>
            {view.revokedOn && <p className={title}>{t('revokedOn', { date: view.revokedOn })}</p>}
            {view.byOwner && <p className="text-body text-muted">{t('revokedOwner')}</p>}
          </div>
          <ul>
            <CodeRow code={view.code} />
          </ul>
        </>
      )}
      {!answered && (
        <Heading className={title}>
          {view.status === 'not_found'
            ? t('notFoundTitle')
            : view.status === 'rate_limited'
              ? t('rateLimited')
              : tErrors('load')}
        </Heading>
      )}
      {answered && (
        <p className="text-small text-muted">
          {t('checkedAt', { date: view.checkedAt.date[locale], time: view.checkedAt.time })}
        </p>
      )}
      {children}
    </div>
  )
}

function Valid({
  view: { kind, title, holder, hoursLabel, issuedOn, school, signatory, partners, code },
  heading: Heading,
}: {
  view: Extract<VerifyView, { status: 'valid' }>
  heading: 'h1' | 'h3'
}) {
  const t = useTranslations('verify')
  const tCertificates = useTranslations('certificates')
  // A long title in large letters would push the name and the date off a phone
  const large = Heading === 'h1' && title.length <= LONG_TITLE
  const facts: [label: string, value: ReactNode][] = [
    [t('field.holder'), holder],
    [t('field.hours'), hoursLabel],
    [t('field.date'), issuedOn],
    [t('field.issuer'), school],
    // A row keeps 6rem for its label. This one is longer: it goes on into the padding instead of breaking in the word
    [t('field.signatory'), signatory && <span className="block pl-9">{signatory}</span>],
    [t('field.partners'), partners.length > 0 && <PartnerSeals partners={partners} className="justify-end" />],
  ]
  return (
    <>
      <div className="flex flex-col gap-3">
        <Heading className="flex">
          <StatusPill kind="certificate_status" status="issued" size="md" label={t('valid')} />
        </Heading>
        <div className="flex flex-col gap-1">
          <p className="text-label text-muted">{tCertificates(`sheetTitle.${kind}`)}</p>
          <p className={cn(large ? 'text-title' : 'text-heading', WORDS)}>{title}</p>
        </div>
      </div>
      <ul>
        {facts.map(
          ([label, value]) =>
            value && (
              <ListRow
                key={label}
                as="li"
                variant="summary"
                label={<span className="whitespace-nowrap @max-[14rem]:whitespace-normal">{label}</span>}
                value={value}
              />
            ),
        )}
        <CodeRow code={code} />
      </ul>
    </>
  )
}

function CodeRow({ code }: { code: string }) {
  const t = useTranslations('verify')
  return (
    <ListRow
      as="li"
      variant="summary"
      label={t('field.code')}
      value={<span className="tracking-code tabular-nums">{code}</span>}
    />
  )
}
