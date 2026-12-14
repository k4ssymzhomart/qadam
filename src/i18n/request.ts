// next-intl without i18n routing (docs/03 §10.2, P1 §5.6 item 8 and §0.5 item 9).
import { getRequestConfig } from 'next-intl/server'
import { cookies, headers } from 'next/headers'
import ru from '../../messages/ru.json'
import { isLocale, resolveLocale, type Locale } from './locales'
import { deepMerge, missingKeys, type MessageTree } from './merge'
import { pseudo } from './pseudo'

const load: Record<Locale, () => Promise<MessageTree>> = {
  ru: async () => ru,
  kk: async () => (await import('../../messages/kk.json')).default,
  en: async () => (await import('../../messages/en.json')).default,
}

let reported = false
async function reportMissingOnce() {
  if (reported || process.env.NODE_ENV !== 'development') return
  reported = true
  for (const locale of ['kk', 'en'] as const) {
    const missing = missingKeys(ru, await load[locale]())
    if (missing.length)
      console.warn(`[i18n] ${locale}.json lacks ${missing.length} key(s), RU renders: ${missing.join(', ')}`)
  }
}

export default getRequestConfig(async ({ locale: requested }) => {
  const cookieStore = await cookies()
  // An explicit getTranslations({ locale }) / getFormatter({ locale }) always wins (P5 category labels, P6 presenter).
  let locale: Locale = isLocale(requested)
    ? requested
    : resolveLocale(cookieStore.get('NEXT_LOCALE')?.value, (await headers()).get('accept-language'))

  // Development aid: cookie qadam_pseudo=1 shows the KK strings stretched by 30 % (never in production).
  const pseudoOn = process.env.VERCEL_ENV !== 'production' && cookieStore.get('qadam_pseudo')?.value === '1'
  if (pseudoOn) locale = 'kk'

  void reportMissingOnce()
  const messages = deepMerge(ru, await load[locale]()) // RU fills gaps: never a raw key on screen
  return { locale, timeZone: 'Asia/Almaty', messages: pseudoOn ? pseudo(messages) : messages }
})
