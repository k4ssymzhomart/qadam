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
] as const

/** Sign-in and sign-up: (auth)/layout.tsx. */
export const authTexts = ['portal', 'onboarding'] as const

/** The start page: (public)/page.tsx. */
export const portalTexts = ['portal'] as const

/** The showcase: (public)/explore/layout.tsx. */
export const exploreTexts = ['explore', 'hackathons', 'volunteer', 'projects'] as const

/** The samples under /dev: dev/layout.tsx. */
export const devTexts = [...appTexts, 'portal', 'verify'] as const

/** The check of a certificate, with a committee's tabs around it: (verify)/layout.tsx. */
export const verifyTexts = ['verify', 'nav'] as const
