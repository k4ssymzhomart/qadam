// «до 17:30» on the day itself, «до 28 дек., 17:30» on another one. For the server, like the formats it takes.
import type { Locale } from '@/i18n/locales'
import { almatyToday } from '@/lib/almaty'
import { formatShortDateTime, formatTime } from '@/lib/dates'

export const formatUntil = (time: string, locale: Locale, now: Date = new Date()): string =>
  (almatyToday(new Date(time)) === almatyToday(now) ? formatTime : formatShortDateTime)(time, locale)
