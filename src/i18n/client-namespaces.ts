// Namespaces the root NextIntlClientProvider receives (P1 §5.6 item 8). A client component that calls
// useTranslations('<ns>') for a namespace missing here appends it in the same commit (AGENTS.md).
export const clientNamespaces = [
  'common',
  'ui',
  'nav',
  'pwa',
  'errors',
  'portal',
  'auth',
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
] as const
