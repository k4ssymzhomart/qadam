import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { Art } from '@/components/ui/art'
import { CelebrationScreen } from '@/components/ui/celebration-screen'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { StatusPill } from '@/components/ui/status-pill'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import { getMyCertificates, type MyCertificate } from '@/features/certificates/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('certificates'))('title')} · ${brand.name}` }
}

/** docs/02 §4.6 */
const ART: Record<MyCertificate['kind'], ArtName> = {
  participation: 'medal-check',
  volunteer_hours: 'medal-heart',
  project_defense: 'medal-star',
  hackathon: 'trophy',
  award: 'rosette',
}

/** /me/certificates (docs/02 §7.15), the plain list of P3; the cards come with P5 and the PDF with P7. */
export default async function CertificatesPage() {
  const viewer = await requireOnboarded()
  const locale = (await getLocale()) as Locale
  const [t, tHome, certificates] = await Promise.all([
    getTranslations('certificates'),
    getTranslations('home'),
    getMyCertificates(viewer, locale),
  ])
  return (
    <div className="mx-auto max-w-reading pb-10" data-testid="certificates">
      <AppHeader variant="pushed" title={t('title')} back="/me" />
      {certificates.length === 0 ? (
        <EmptyState
          art="rosette"
          title={t('empty')}
          body={t('emptyBody')}
          action={{ href: '/volunteer', children: tHome('cta.find') }}
          className="px-page lg:px-page-lg pt-10"
        />
      ) : (
        <ul className="px-page lg:px-page-lg pt-2" data-testid="certificates-list">
          {certificates.map(({ id, code, kind, title, dateLabel, revoked }) => (
            <ListRow
              key={id}
              as="li"
              data-testid="certificate-row"
              data-id={id}
              leading={<Art name={ART[kind]} size={28} />}
              label={title}
              sublabel={
                <>
                  {t(`kind.${kind}`)} · {dateLabel}
                  <span className="block tabular-nums tracking-code">{code}</span>
                </>
              }
              trailing={revoked ? 'tag' : 'none'}
              trailingContent={
                revoked && <StatusPill kind="certificate_status" status="revoked" label={t('status.revoked')} />
              }
            />
          ))}
        </ul>
      )}
      {certificates.some((c) => !c.revoked) && (
        <CelebrationScreen
          art="rosette"
          title={t('first')}
          primary={{ children: t('open') }}
          storageKey="qadam:celebrated:first_certificate"
          data-testid="first-certificate"
        />
      )}
    </div>
  )
}
