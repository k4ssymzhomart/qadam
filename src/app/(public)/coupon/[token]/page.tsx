import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { PublicShell } from '@/components/shell/public-shell'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { brand } from '@/config/brand'
import { CouponIsOver, RedeemCoupon, RedeemPage } from '@/features/launch/components/redeem-coupon'
import { getCouponInfo, getScanCampaigns } from '@/features/launch/queries'
import { couponInfoTexts } from '@/i18n/client-namespaces'
import type { Locale } from '@/i18n/locales'
import { MoreTexts } from '@/i18n/more-texts'
import { roleHome } from '@/lib/auth/routes'
import { requireViewer } from '@/lib/auth/viewer'

/** The same for everybody: the history of a browser keeps it. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('launch.couponInfo'))('title', { brand: brand.name }) }
}

/**
 * /coupon/[token] (docs/04 §4.6): what the camera of any phone opens. Looking never redeems, and a stranger learns nothing
 * about the coupon. Without a `loading.tsx`: the holder is sent on by the answer itself, before anything is drawn.
 */
export default async function CouponInfoPage({ params }: PageProps<'/coupon/[token]'>) {
  const [{ token }, locale, t] = await Promise.all([
    params,
    getLocale() as Promise<Locale>,
    getTranslations('launch.couponInfo'),
  ])
  const info = await getCouponInfo(token, locale)
  if (!info) return <Frame title={t('notFound', { brand: brand.name })} data-testid="coupon-info-not-found" />

  switch (info.for) {
    case 'holder':
      redirect(`/me/coupon?c=${info.slug}`)
    case 'stranger': {
      const go = await getTranslations('launch.go')
      return (
        <Frame
          title={t('title', { brand: brand.name })}
          body={
            <>
              {t('body')}
              <span className="mt-3 block">{t('about', { brand: brand.name })}</span>
            </>
          }
          data-testid="coupon-info"
        >
          <Button variant="white" block href="/" className="@max-[14rem]/page:bg-mist">
            {go('endedCta', { brand: brand.name })}
          </Button>
        </Frame>
      )
    }
    case 'scanner': {
      const viewer = await requireViewer()
      const { title, prize, status, redeemedAt } = info
      const coupon = {
        title,
        prize,
        campaigns: await getScanCampaigns(viewer, locale),
        homeHref: roleHome(viewer),
        serverNow: new Date().toISOString(),
      }
      return (
        <MoreTexts names={couponInfoTexts}>
          {status === 'active' ? (
            <RedeemPage {...coupon}>
              <Frame cta="none" title={t('coordTitle')} body={t('coordBody', { title })} data-testid="coupon-info">
                <RedeemCoupon token={token} {...coupon} />
              </Frame>
            </RedeemPage>
          ) : (
            <main id="main">
              <CouponIsOver redeemedAt={redeemedAt} {...coupon} />
            </main>
          )}
        </MoreTexts>
      )
    }
  }
}

type FrameProps = {
  title: string
  body?: ReactNode
  /** `none`: the page has an ink action of its own */
  cta?: 'none'
  children?: ReactNode
  'data-testid': string
}

function Frame({ title, body, cta, children, ...rest }: FrameProps) {
  return (
    <PublicShell cta={cta}>
      <div className="@container/page mx-auto flex min-h-[60dvh] w-full max-w-column flex-col justify-center px-page py-6 max-[359px]:px-page-sm">
        {/* Very large text needs the whole width: no card around it then, and at 200 % a smaller title */}
        <Card
          tone="mist"
          radius="sheet"
          padding={24}
          className="@max-[14rem]/page:bg-transparent @max-[14rem]/page:p-0 @max-[14rem]/page:hyphens-auto @max-[12rem]/page:[&_h1]:text-heading @max-[9rem]/page:[&_h1]:text-body-strong"
          {...rest}
        >
          <EmptyState art="gift" title={title} body={body} headingLevel="h1" />
          {children}
        </Card>
      </div>
    </PublicShell>
  )
}
