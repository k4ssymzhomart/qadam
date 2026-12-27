import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { CelebrationScreen } from '@/components/ui/celebration-screen'
import { EmptyState } from '@/components/ui/empty-state'
import { brand } from '@/config/brand'
import { CertificateList } from '@/features/certificates/components/certificate-list'
import { getMyCertificates } from '@/features/certificates/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('certificates'))('title')} · ${brand.name}` }
}

/** /me/certificates (docs/02 §7.15) [F4.1]: the cards, and one of them in a sheet with its PDF, link and QR. */
export default async function CertificatesPage() {
  const viewer = await requireOnboarded()
  const locale = (await getLocale()) as Locale
  const [t, tHome, certificates] = await Promise.all([
    getTranslations('certificates'),
    getTranslations('home'),
    getMyCertificates(viewer, locale),
  ])
  return (
    <div className="lg:min-h-dvh lg:bg-mist" data-testid="certificates">
      <div className="mx-auto max-w-app pb-10">
        <AppHeader variant="pushed" onMist title={t('title')} back="/me" />
        <div className="px-page pt-2 max-[359px]:px-page-sm lg:px-page-lg lg:pt-4">
          {certificates.length === 0 ? (
            <EmptyState
              art="rosette"
              title={t('empty')}
              body={t('emptyBody')}
              action={{ href: '/volunteer', children: tHome('cta.find') }}
              className="pt-8"
            />
          ) : (
            <CertificateList certificates={certificates} />
          )}
        </div>
      </div>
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
