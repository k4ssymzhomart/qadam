// next-intl type safety (docs/03 §10.2): keys are checked against the RU source file.
import type { Locale } from './i18n/locales'

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale
    Messages: typeof import('../messages/ru.json')
  }
}
