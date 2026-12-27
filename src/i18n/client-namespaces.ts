// The texts that client components see (P1 §5.6 item 8). A page carries every text it gives to the browser, so the root
// layout gives what all pages use, and a layout or a page adds its own with <MoreTexts names={…}> (more-texts.tsx): a
// namespace or a part of one. A client component that calls useTranslations('<ns>') for a namespace its pages lack adds
// it in the same commit (AGENTS.md); tests/unit/i18n/client-texts.test.ts names the page, the text and the component.

/** Every page: src/app/layout.tsx. */
export const sharedTexts = ['common', 'ui', 'errors', 'auth', 'pwa'] as const

/** Everything signed-in: (app)/layout.tsx. */
export const appTexts = [
  'nav',
  'onboarding',
  'home',
  'privacy',
  'categories',
  'teacher',
  'settings',
  'profile',
  'admin',
  'volunteer',
  'attendance',
  'scan',
  'notifications',
  'certificates',
  'projects',
  'teams',
  'hackathons',
  'explore',
  'committee',
  'export',
  'search',
  'verify.wrongFormat', // an answer of certificates/actions.ts, whose other actions the staff's sheets call
] as const

/** The buffet scanner: (app)/scan/page.tsx. */
export const scanTexts = ['launch.scan', 'launch.result', 'launch.shift'] as const
/** The same page for somebody who may not scan */
export const scanLockedTexts = ['launch.coupon.reload'] as const

/** Sign-in and sign-up: (auth)/layout.tsx. */
export const authTexts = ['portal', 'onboarding'] as const

/** The start page: (public)/page.tsx. */
export const portalTexts = ['portal'] as const

/** The showcase: (public)/explore/layout.tsx. */
export const exploreTexts = ['explore', 'hackathons', 'volunteer', 'projects'] as const

/** The samples under /dev: dev/layout.tsx. */
export const devTexts = [...appTexts, 'portal', 'verify', 'launch'] as const

/** The check of a certificate, with a committee's tabs around it and its last checks: (verify)/layout.tsx. */
export const verifyTexts = ['verify', 'nav', 'certificates.status'] as const

/** «Проверить грамоту» in a portfolio: (committee)/committee/students/[id]/page.tsx. */
export const portfolioTexts = ['verify'] as const

/** What the poster of a launch leads to: (public)/go/[slug]/page.tsx. */
export const goTexts = [
  'launch.go',
  'launch.profile',
  'launch.inapp',
  'launch.coupon', // `CouponStateView`
  'settings.signOut',
  'onboarding.termsTitle',
  'onboarding.privacyTitle',
] as const

/** The coupon of a launch: (app)/me/coupon/layout.tsx. */
export const couponTexts = ['launch.coupon', 'launch.go', 'launch.profile'] as const

/** The campaigns of a launch with «Новая кампания»: (admin)/admin/campaigns/page.tsx. */
export const campaignListTexts = ['launch.admin', 'launch.profile.school'] as const

/** «Погасить» on the page that a camera opens, for a coordinator alone: (public)/coupon/[token]/page.tsx. */
export const couponInfoTexts = ['launch.couponInfo', 'launch.scan', 'launch.result'] as const

/** One campaign: (admin)/admin/campaigns/[slug]/page.tsx. */
export const campaignTexts = [
  'launch.admin',
  'launch.stats',
  'launch.shift',
  'launch.screen.paused',
  'launch.screen.stale',
  'launch.go.outOfStockTitle',
  'launch.go.endedTitle',
  'launch.scan.until',
  'launch.scan.latency',
  'launch.result.usedBy',
  'launch.result.test',
  'launch.coupon.testRibbon',
  'launch.coupon.active',
  'launch.coupon.voidTitle',
  'launch.profile.school',
] as const

/** The projector and the poster of a campaign: (admin)/admin/campaigns/[slug]/screen/page.tsx. */
export const presenterTexts = ['launch.screen'] as const
