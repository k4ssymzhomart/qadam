import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { CouponCard } from '@/components/launch/coupon-card'
import { CouponStateView } from '@/components/launch/coupon-state'
import { SignOutButton } from '@/components/launch/sign-out-button'
import { brand } from '@/config/brand'
import { ClaimNow } from '@/features/launch/components/claim-now'
import { getCouponPage } from '@/features/launch/queries'
import { CouponTelegram } from '@/features/telegram/components/coupon-telegram'
import { first } from '@/features/works/feed-state'
import type { Locale } from '@/i18n/locales'
import { requireViewer } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('launch.coupon'))('pageTitle')} · ${brand.name}` }
}

/**
 * /me/coupon (docs/02 §7.25): the coupon of `?c=<campaign>`, else the newest one of a campaign that runs, or in words why
 * there is none. Opening the page issues nothing.
 */
export default async function MyCouponPage({ searchParams }: PageProps<'/me/coupon'>) {
  const [viewer, { c }, locale] = await Promise.all([requireViewer(), searchParams, getLocale()])
  const page = await getCouponPage(viewer, first(c) ?? null, locale as Locale)
  if (!page) redirect('/home')
  // `key`: another campaign is another coupon, nothing of the first one stays in the card
  if (page.coupon)
    return (
      <CouponCard
        key={page.coupon.id}
        data={page}
        action={<CouponTelegram viewer={viewer} slug={page.campaign.slug} />}
      />
    )
  const { campaign, state, values, serverNow } = page
  if (campaign && (state === 'issuing' || state === 'not_started')) {
    const t = await getTranslations('launch.go')
    return (
      <ClaimNow
        slug={campaign.slug}
        serverNow={serverNow}
        opensAt={campaign.window.registration_starts_at}
        values={values}
        account={<SignOutButton slug={campaign.slug}>{t('signedInAs', { name: viewer.displayName })}</SignOutButton>}
      />
    )
  }
  return <CouponStateView state={state} values={values} />
}
