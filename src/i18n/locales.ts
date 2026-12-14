// Pure locale helpers (docs/03 §10.1, P1 §5.6 item 8). The self-names are the only Cyrillic allowed here.
export const locales = ['ru', 'kk', 'en'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'ru'

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (locales as readonly string[]).includes(value)

/** First supported base language of an `Accept-Language` header; the common wrong tag `kz` means `kk`. */
export function fromAcceptLanguage(header: string | null | undefined): Locale | undefined {
  for (const part of header?.split(',') ?? []) {
    const base = part.split(';')[0]?.trim().toLowerCase().split('-')[0]
    const mapped = base === 'kz' ? 'kk' : base
    if (isLocale(mapped)) return mapped
  }
  return undefined
}

/** The `NEXT_LOCALE` cookie, then `Accept-Language`, then ru. (P2 copies `profiles.locale` into the cookie.) */
export function resolveLocale(cookie: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  return isLocale(cookie) ? cookie : (fromAcceptLanguage(acceptLanguage) ?? defaultLocale)
}

/** Each language named in itself (switcher rows carry `lang`), plus the compact pill label. */
export const localeLabels: Record<Locale, { name: string; short: string }> = {
  ru: { name: 'Русский', short: 'Рус' },
  kk: { name: 'Қазақша', short: 'Қаз' },
  en: { name: 'English', short: 'Eng' },
}
