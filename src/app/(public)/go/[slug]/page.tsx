import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { CouponStateView } from '@/components/launch/coupon-state'
import { LaunchMoment } from '@/components/launch/launch-moment'
import { SignOutButton } from '@/components/launch/sign-out-button'
import { FocusedShell } from '@/components/shell/focused-shell'
import { PublicShell } from '@/components/shell/public-shell'
import { Notice } from '@/components/ui/notice'
import { ToastProvider } from '@/components/ui/toast'
import { brand } from '@/config/brand'
import type { AuthError } from '@/features/launch/components/auth-notice'
import { ClaimNow } from '@/features/launch/components/claim-now'
import { GoAttribution } from '@/features/launch/components/go-attribution'
import { GoHeader } from '@/features/launch/components/go-header'
import { GoLanding } from '@/features/launch/components/go-landing'
import { LastStep } from '@/features/launch/components/last-step'
import { entrySource } from '@/features/launch/config'
import { completeLaunchProfile } from '@/features/launch/go-actions'
import { inAppStatus } from '@/features/launch/inapp'
import { getCampaignForGo, getGoViewer } from '@/features/launch/queries'
import { couponViewState, deriveCampaignState, takesSignUps } from '@/features/launch/state'
import { stateValues, textIn } from '@/features/launch/texts'
import { goTexts } from '@/i18n/client-namespaces'
import type { Locale } from '@/i18n/locales'
import { MoreTexts } from '@/i18n/more-texts'

type Props = PageProps<'/go/[slug]'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, t] = await Promise.all([params, getTranslations('launch')])
  const title = (await getCampaignForGo(slug)) ? t('coupon.title') : t('go.notFoundTitle')
  return { title: `${title} · ${brand.name}`, description: t('screen.sub') }
}

/**
 * /go/[slug] (docs/04 §3.8, §4.2): what a phone opens from the big screen, a poster or a link. Three hundred of them come in
 * the same minute, so it reads once and works before its scripts are there. Opening it issues nothing: the preview of a
 * link opens it too. Without a `loading.tsx`: who has a coupon is sent on, and who has a wrong address gets a real 404.
 */
export default async function GoPage({ params, searchParams }: Props) {
  const [{ slug }, { src, auth_error }, locale, asked] = await Promise.all([
    params,
    searchParams,
    getLocale() as Promise<Locale>,
    headers(),
  ])
  const campaign = await getCampaignForGo(slug)
  if (!campaign) notFound()
  const viewer = await getGoViewer(campaign.id)
  if (viewer.signedIn && viewer.couponExists) redirect(`/me/coupon?c=${campaign.slug}`)

  const now = new Date()
  const state = deriveCampaignState(campaign, now)
  if (state === 'not_found') notFound()
  const t = await getTranslations('launch.go')
  const ribbon = campaign.isTest && (
    <Notice tone="warning" className="text-start" data-testid="go-test-ribbon">
      {t('testRibbon')}
    </Notice>
  )
  const account = viewer.signedIn ? viewer.firstName || viewer.email || '' : ''
  const signOut = (onWhite: boolean) => (
    <SignOutButton slug={campaign.slug} onWhite={onWhite}>
      {t('signedInAs', { name: account })}
    </SignOutButton>
  )

  let page: ReactNode
  if (viewer.signedIn && viewer.onboarded) {
    const view = couponViewState(null, campaign, now)
    const values = stateValues(view, campaign.slug, campaign, locale)
    page = (
      <Focused>
        <LaunchMoment header={<GoHeader />}>
          {ribbon && <div className="mb-6 w-full">{ribbon}</div>}
          {view === 'issuing' || view === 'not_started' ? (
            <ClaimNow
              slug={campaign.slug}
              serverNow={now.toISOString()}
              opensAt={campaign.registration_starts_at}
              values={values}
              account={signOut(false)}
            />
          ) : (
            <>
              <CouponStateView state={view} values={values} />
              {signOut(false)}
            </>
          )}
        </LaunchMoment>
      </Focused>
    )
  } else if (viewer.signedIn && takesSignUps(state)) {
    page = (
      <Focused>
        <LastStep
          action={completeLaunchProfile.bind(null, campaign.slug)}
          slug={campaign.slug}
          made={now.toISOString()}
          school={textIn(campaign.school, locale)}
          firstName={viewer.firstName}
          lastName={viewer.lastName}
          account={account}
          ribbon={ribbon}
        />
      </Focused>
    )
  } else {
    page = (
      <PublicShell topBar="fromTablet" cta="none">
        <GoLanding
          campaign={campaign}
          state={state}
          now={now}
          agent={inAppStatus(asked.get('user-agent') ?? '')}
          error={ERRORS.find((error) => error === auth_error) ?? null}
          account={viewer.signedIn ? signOut(true) : undefined}
          ribbon={ribbon}
        />
      </PublicShell>
    )
  }
  return (
    <MoreTexts names={goTexts}>
      <GoAttribution slug={campaign.slug} src={entrySource(src)} />
      {page}
    </MoreTexts>
  )
}

/** Any other word in the address says nothing. */
const ERRORS: readonly AuthError[] = ['other_browser', 'google']

const Focused = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <FocusedShell header={null} inlineAction>
      {children}
    </FocusedShell>
  </ToastProvider>
)
