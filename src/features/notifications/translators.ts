// The texts of everything that is written without a request: Telegram and the jobs (P7 §5.6). No cookie decides here, the
// language comes from the profile. The three files are imported as they are; Russian fills a gap, as on the pages.
import 'server-only'
import { createTranslator } from 'next-intl'
import { isReason } from '@/features/reports/schemas'
import { roleLabel, roleWord } from '@/features/teams/roles'
import { defaultLocale, isLocale, type Locale } from '@/i18n/locales'
import { deepMerge, type MessageTree } from '@/i18n/merge'
import { formatCardDateTime, formatDate, formatNumber, formatTime } from '@/lib/dates'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import type { NotificationFormat } from './kinds'

const files: Record<Locale, MessageTree> = { ru, kk, en }

function build(locale: Locale) {
  const base = {
    locale,
    messages: deepMerge(ru, files[locale]) as typeof ru,
    timeZone: 'Asia/Almaty',
    // On a page a missing text shows its key. A message to a person is not sent at all then, or falls back to its title.
    onError: (error: Error) => {
      throw error
    },
  }
  const teams = createTranslator({ ...base, namespace: 'teams' })
  const reasons = createTranslator({ ...base, namespace: 'common.report.reason' })
  const format: NotificationFormat = {
    dateTime: (value) => formatCardDateTime(value, locale),
    date: (value) => formatDate(value, locale),
    time: (value) => formatTime(value, locale),
    hours: (value) => formatNumber(value, locale),
    role: (title) => roleLabel(title, teams),
    roleWord: (title) => roleWord(title, teams, locale),
    reason: (code) => (isReason(code) ? reasons(code) : null),
  }
  return {
    locale,
    /** All messages: `t('launch.coupon.…')` */
    t: createTranslator(base),
    notifications: createTranslator({ ...base, namespace: 'notifications' }),
    telegram: createTranslator({ ...base, namespace: 'telegram' }),
    format,
  }
}
export type Translators = ReturnType<typeof build>

const built = new Map<Locale, Translators>()
/** For the language of a profile; anything else is Russian. Every one of them throws for a text that is missing or incomplete. */
export function translatorsFor(language: string | null | undefined): Translators {
  const locale = isLocale(language) ? language : defaultLocale
  let words = built.get(locale)
  if (!words) built.set(locale, (words = build(locale)))
  return words
}
