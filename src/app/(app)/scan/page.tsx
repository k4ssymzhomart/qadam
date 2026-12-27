import type { Metadata, Viewport } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { z } from 'zod'
import { ReloadButton } from '@/components/launch/reload-button'
import { FocusedFlowBoundary } from '@/components/pwa/install-provider'
import { QRCard } from '@/components/qr/qr-card'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedShell } from '@/components/shell/focused-shell'
import { StatusScreen } from '@/components/ui/status-screen'
import { brand } from '@/config/brand'
import { color } from '@/config/tokens'
import { AttendanceBoard } from '@/features/attendance/components/attendance-board'
import { NoGrant } from '@/features/attendance/components/no-grant'
import { ScanTargetPicker } from '@/features/attendance/components/scan-target-picker'
import { getAttendanceBoard } from '@/features/attendance/queries'
import { AttendanceLink } from '@/features/launch/components/attendance-link'
import { CampaignPicker } from '@/features/launch/components/campaign-picker'
import { CouponScanner } from '@/features/launch/components/coupon-scanner'
import { PhoneOnly } from '@/features/launch/components/phone-only'
import { getScanCampaigns } from '@/features/launch/queries'
import { getLiveScanTargets } from '@/features/profile/hours-queries'
import { getSchoolStudents } from '@/features/volunteer/queries'
import { scanLockedTexts, scanTexts } from '@/i18n/client-namespaces'
import type { Locale } from '@/i18n/locales'
import { MoreTexts } from '@/i18n/more-texts'
import { roleHome } from '@/lib/auth/routes'
import { requireOnboarded } from '@/lib/auth/viewer'
import { renderQrSvg } from '@/lib/qr'
import { getSiteUrl } from '@/lib/site-url'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('scan'))('title')} · ${brand.name}` }
}

/** The buffet's scanner is dark up to the edge of the phone (docs/02 §6.12); the list of an action is a white page. */
export async function generateViewport({ searchParams }: PageProps<'/scan'>): Promise<Viewport> {
  return (await searchParams).initiative === undefined ? { themeColor: color.ink } : {}
}

/** Wide enough to read, as narrow as a phone's list */
const COLUMN = 'mx-auto w-full max-w-column px-page py-6 max-[359px]:px-page-sm'

/**
 * /scan (docs/01 §4.2, docs/02 §7.26): student coordinators work here with the camera. Who holds the right for a campaign
 * that runs scans coupons, `?c=` chooses one of several. Everybody else marks participants: `?initiative=` is the action;
 * without it a single open action is taken, several are offered. Curators mark on the action's own page.
 */
export default async function ScanPage({ searchParams }: PageProps<'/scan'>) {
  const viewer = await requireOnboarded()
  const [{ initiative, c }, locale, t] = await Promise.all([
    searchParams,
    getLocale() as Promise<Locale>,
    getTranslations(),
  ])
  const page = (children: ReactNode, home = '/home') => (
    <FocusedShell header={<AppHeader variant="focused" title={t('scan.title')} close={home} />}>
      {children}
    </FocusedShell>
  )

  if (initiative !== undefined) {
    const id = z.uuid().safeParse(initiative)
    const view = id.success ? await getAttendanceBoard(id.data, viewer, locale) : null
    if (!view || view.notCurator || view.mode !== 'coordinator') return page(<NoGrant />)
    const students = view.status === 'published' ? await getSchoolStudents(viewer, locale) : []
    return page(<AttendanceBoard key={view.initiativeId} data={view} grants={view.grants} students={students} />)
  }

  const [campaigns, targets] = await Promise.all([getScanCampaigns(viewer, locale), getLiveScanTargets(viewer, locale)])
  const home = roleHome(viewer)

  if (campaigns.length > 0) {
    const chosen = campaigns.length === 1 ? campaigns[0] : campaigns.find((campaign) => campaign.slug === c)
    const elsewhere = targets.length > 0 ? <AttendanceLink targets={targets} /> : undefined
    const atDesk = (
      <div className={COLUMN}>
        <div className="flex flex-col items-center gap-3 text-center" data-testid="scan-desktop">
          <h1 className="text-title">{t('launch.scan.desktop')}</h1>
          <p className="text-body text-muted">{t('launch.scan.desktopBody')}</p>
          <QRCard svg={await renderQrSvg(`${getSiteUrl()}/scan`)} alt={t('launch.scan.desktopQrAlt')} />
          {elsewhere}
        </div>
      </div>
    )
    return (
      <MoreTexts names={scanTexts}>
        <PhoneOnly instead={page(atDesk, home)}>
          {chosen ? (
            <FocusedFlowBoundary>
              <main id="main">
                <CouponScanner
                  key={chosen.id}
                  campaign={chosen}
                  campaigns={campaigns}
                  homeHref={home}
                  serverNow={new Date().toISOString()}
                  elsewhere={elsewhere}
                />
              </main>
            </FocusedFlowBoundary>
          ) : (
            page(
              <div className={COLUMN}>
                <CampaignPicker campaigns={campaigns} grants={viewer.liveGrants} elsewhere={elsewhere} />
              </div>,
              home,
            )
          )}
        </PhoneOnly>
      </MoreTexts>
    )
  }

  if (targets.length === 1) redirect(`/scan?initiative=${targets[0]!.id}`)
  if (targets.length > 1)
    return page(
      <div className={COLUMN}>
        <ScanTargetPicker targets={targets} />
      </div>,
    )

  // Said before any camera starts (P6-S12). A coordinator on a day without an action has the right and is told what is missing.
  const nothingToday = viewer.liveGrants.some((grant) => grant.scope !== 'campaign')
  return page(
    <MoreTexts names={scanLockedTexts}>
      <StatusScreen
        kind="noAccess"
        title={t('launch.scan.noGrantTitle')}
        body={t(nothingToday ? 'scan.nothingToday' : 'launch.scan.noGrantBody')}
        action={{ href: home, children: t('common.home') }}
        data-testid="scan-no-grant"
      />
      {!nothingToday && (
        <div className="-mt-4 px-page pb-6 max-[359px]:px-page-sm md:flex md:justify-center">
          <ReloadButton onWhite />
        </div>
      )}
    </MoreTexts>,
    home,
  )
}
