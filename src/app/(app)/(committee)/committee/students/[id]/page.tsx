import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { getLocale, getTranslations } from 'next-intl/server'
import { VerifySheet } from '@/components/certificates/verify-sheet'
import { PortfolioView } from '@/components/committee/portfolio-view'
import { StatusScreen } from '@/components/ui/status-screen'
import { brand } from '@/config/brand'
import { track } from '@/features/analytics/track'
import { verifyCode } from '@/features/certificates/actions'
import { toggleShortlist } from '@/features/committee/actions'
import { PdfDownload } from '@/features/committee/components/pdf-download'
import { SeatRevoked } from '@/features/committee/components/seat-revoked'
import { getStudentPortfolio } from '@/features/committee/queries'
import { getWorkFileUrl } from '@/features/works/actions'
import { portfolioTexts } from '@/i18n/client-namespaces'
import type { Locale } from '@/i18n/locales'
import { MoreTexts } from '@/i18n/more-texts'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Never a name: the title goes into the history of the browser. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('export'))('pdf.title')} · ${brand.name}` }
}

/**
 * `/committee/students/[id]` (docs/02 §7.22): what the school has confirmed about one student [F1.3]. Every time this page is
 * made the student reads «{вуз} · {дата}»: links to it carry `prefetch={false}`, and nothing on it may ask for it again.
 */
export default async function StudentPage({ params }: PageProps<'/committee/students/[id]'>) {
  // Going from page to page does not ask the layout again.
  const viewer = await requireOnboarded({ roleHint: 'committee' })
  if (!viewer.isCommittee) return <SeatRevoked />
  const [{ id }, locale] = await Promise.all([params, getLocale() as Promise<Locale>])
  const page = await getStudentPortfolio(id, locale)

  if (page.state !== 'ok') {
    const t = await getTranslations('committee')
    const back = { href: '/committee', children: t('backToSearch') }
    const full = 'min-h-[calc(100dvh-var(--tabbar-h))] md:min-h-dvh'
    return page.state === 'hidden' ? (
      <StatusScreen kind="noAccess" title={t('hidden')} action={back} className={full} data-testid="portfolio-hidden" />
    ) : (
      <StatusScreen
        kind="error"
        title={t('limitedTitle')}
        body={t('limitedBody')}
        action={back}
        className={full}
        data-testid="portfolio-limited"
      />
    )
  }

  await track(
    'portfolio_viewed',
    { viewer: 'committee' },
    { userId: viewer.id, role: viewer.role, locale, userAgent: (await headers()).get('user-agent') },
  )
  return (
    <MoreTexts names={portfolioTexts}>
      <PortfolioView
        mode="committee"
        portfolio={page.portfolio}
        getFileUrl={getWorkFileUrl}
        saved={page.saved}
        star={toggleShortlist}
        check={({ code, title }) => <VerifySheet code={code} title={title} verify={verifyCode} />}
        download={<PdfDownload studentId={page.portfolio.id} />}
      />
    </MoreTexts>
  )
}
