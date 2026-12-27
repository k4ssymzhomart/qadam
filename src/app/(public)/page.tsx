import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { PublicShell } from '@/components/shell/public-shell'
import { SplitLayout } from '@/components/shell/split-layout'
import { HeroBlock } from '@/components/ui/hero-block'
import { Logo } from '@/components/ui/logo'
import { Notice } from '@/components/ui/notice'
import { PortalViewed } from '@/features/analytics/components/portal-viewed'
import { PortalAuth } from '@/features/auth/components/portal-auth'
import { PortalCounters } from '@/features/stats/components/portal-counters'
import { getPortalCounters } from '@/features/stats/queries'
import { portalTexts } from '@/i18n/client-namespaces'
import { MoreTexts } from '@/i18n/more-texts'
import { roleHome } from '@/lib/auth/routes'
import { getViewer } from '@/lib/auth/viewer'

// The portal (P1 §6.2, docs/02 §7.1, archetype A). Indexable (docs/03 §18.6).
export const metadata: Metadata = { robots: { index: true, follow: true } }

export default async function PortalPage({ searchParams }: PageProps<'/'>) {
  const [viewer, { error, error_code }] = await Promise.all([getViewer(), searchParams])
  if (viewer) redirect(roleHome(viewer))
  // Five minutes after the way to Google began, Auth has forgotten where to return to and sends the visitor here
  if (error ?? error_code) redirect('/auth/callback?error=expired')
  const [t, tAuth, counters] = await Promise.all([
    getTranslations('portal'),
    getTranslations('auth'),
    getPortalCounters(),
  ])
  return (
    <MoreTexts names={portalTexts}>
      <PublicShell topBar="fromTablet" cta="none">
        <SplitLayout
          art="stairs"
          supports={['gradcap', 'medal-check']}
          panel="half"
          belowTopBar
          panelFooter={counters && <PortalCounters counters={counters} />}
          hero={
            <div className="md:px-page md:pt-6">
              <HeroBlock
                art="stairs"
                size="compact"
                data-testid="portal-hero"
                className="md:mx-auto md:max-w-column"
                header={
                  <div className="flex min-h-header items-center justify-between gap-2 px-page pt-(--safe-top) md:hidden">
                    <Logo tone="light" size="sm" />
                    <LanguageSwitcher variant="inline" tone="onViolet" className="justify-end" />
                  </div>
                }
              />
            </div>
          }
        >
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <h1 data-testid="portal-headline" className="text-title lg:text-title-xl">
                {t('headline')}
              </h1>
              <p className="text-body text-muted">{t('lead')}</p>
            </div>
            <Notice tone="info" data-testid="portal-installed-notice" className="hidden standalone:flex">
              {tAuth('installedSignIn')}
            </Notice>
            <PortalAuth />
            <PortalViewed />
          </div>
        </SplitLayout>
      </PublicShell>
    </MoreTexts>
  )
}
