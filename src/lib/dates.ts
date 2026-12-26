// Server-side date and number formatting (docs/02 §8.4, docs/03 §10.4). Asia/Almaty, 24-hour, en → en-GB,
// the Intl output unchanged. Client components receive these strings preformatted.
import 'server-only'
import type { Locale } from '@/i18n/locales'

const TIME_ZONE = 'Asia/Almaty'
type DateInput = Date | string | number

const intlLocale = (locale: Locale) => (locale === 'en' ? 'en-GB' : locale)
const toDate = (value: DateInput) => (value instanceof Date ? value : new Date(value))
const cache = new Map<string, Intl.DateTimeFormat>()

function formatter(name: string, options: Intl.DateTimeFormatOptions, locale: Locale): Intl.DateTimeFormat {
  const id = `${name}:${locale}`
  let f = cache.get(id)
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(locale), { ...options, timeZone: TIME_ZONE })
    cache.set(id, f)
  }
  return f
}
const dateFormat = (name: string, options: Intl.DateTimeFormatOptions) => (value: DateInput, locale: Locale) =>
  formatter(name, options, locale).format(toDate(value))

/** Upper-cases the first character only: for a date that starts a line (docs/02 §8.4 rule 3). */
export const capitalizeFirst = (s: string) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s)

/** «пн, 14 дек., 10:00» · «14 жел., дс, 10:00» · "Mon 14 Dec, 10:00" */
export const formatCardDateTime = dateFormat('card', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const overline = dateFormat('overline', { weekday: 'long', day: 'numeric', month: 'long' })
/** «Понедельник, 14 декабря» (starts a line, so the first letter is upper-cased) */
export const formatOverline = (value: DateInput, locale: Locale) => capitalizeFirst(overline(value, locale))
/** «14 декабря» · «14 желтоқсан» · "14 December" */
export const formatDate = dateFormat('date', { day: 'numeric', month: 'long' })
/** «14 декабря 2026 г.» · «2026 ж. 14 желтоқсан» · "14 December 2026" */
export const formatDateWithYear = dateFormat('dateYear', { day: 'numeric', month: 'long', year: 'numeric' })
const SHORT = { day: 'numeric', month: 'short' } as const
/** «14 дек.» · «14 жел.» · "14 Dec" */
export const formatShortDate = dateFormat('short', SHORT)
/** «14 дек. 2026 г.» · «2026 ж. 14 жел.» · "14 Dec 2026" */
export const formatShortDateWithYear = dateFormat('shortYear', { ...SHORT, year: 'numeric' })
/** «14–15 дек.» · «30 нояб. – 2 дек.», one date when both are on the same day */
export const formatDateRange = (from: DateInput, to: DateInput, locale: Locale): string =>
  formatter('short', SHORT, locale).formatRange(toDate(from), toDate(to))
/** «10:00» */
export const formatTime = dateFormat('time', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
/** «14 дек., 10:00» · «14 жел., 10:00» · "14 Dec, 10:00" (deadlines) */
export const formatShortDateTime = dateFormat('shortTime', {
  ...SHORT,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
/** «пн» · «дс» · "Mon" (week-strip pegs) */
export const formatWeekdayShort = dateFormat('weekday', { weekday: 'short' })

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86_400],
  ['month', 30 * 86_400],
  ['week', 7 * 86_400],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
]

/** «2 часа назад» · «вчера» (notifications). `now` is injectable for tests. */
export function formatRelative(value: DateInput, locale: Locale, now: DateInput = Date.now()): string {
  const seconds = (toDate(value).getTime() - toDate(now).getTime()) / 1000
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' })
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size || unit === 'second') return rtf.format(Math.round(seconds / size), unit)
  }
  return rtf.format(0, 'second')
}

/** «1 240» · «2,4» (ru, kk) · "1,240" · "2.4" (en) */
export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlLocale(locale), options).format(value)
}

/** «2,4 МБ» · «320 кБ» (files, on the server: Chrome has no Kazakh in `Intl`) */
export function formatFileSize(bytes: number, locale: Locale): string {
  const mb = bytes / 1024 / 1024
  return mb < 0.1
    ? formatNumber(Math.max(1, bytes / 1024), locale, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 })
    : formatNumber(mb, locale, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 })
}

/**
 * The value of a `datetime-local` field, read as Almaty time (UTC+5 all year); null when it is not a real date.
 * '2026-12-20T18:00' → 2026-12-20T13:00:00.000Z
 */
export function parseAlmatyLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const wall = new Date(`${value}Z`)
  // Date rolls 31 February over into March: only a value that reads back unchanged was real.
  if (Number.isNaN(wall.getTime()) || wall.toISOString().slice(0, 16) !== value) return null
  return new Date(wall.getTime() - 5 * 3_600_000)
}

/** The other way round: an instant as the value of a `datetime-local` field in Almaty time. */
export const toAlmatyLocal = (value: DateInput): string =>
  new Date(toDate(value).getTime() + 5 * 3_600_000).toISOString().slice(0, 16)
