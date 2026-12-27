// The clock on the card and on the result screens. Digits only and safe in the browser: Almaty is UTC+5 all year, so nothing
// asks the phone, whose time zones may be from before March 2024 (UTC+6). Words around a time and dates with a month come from
// the server (`src/lib/dates.ts`).
import { ALMATY_OFFSET_MIN, almatyToday, toMs, type Instant } from '@/lib/almaty'

/** `HH:MM:SS`, or '' when there is no time to show */
export function formatClockSeconds(time: Instant | null | undefined): string {
  const ms = time ? toMs(time) + ALMATY_OFFSET_MIN * 60_000 : Number.NaN
  return Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(11, 19)
}

/** `HH:MM` */
export const formatClock = (time: Instant | null | undefined): string => formatClockSeconds(time).slice(0, 5)

/** `DD.MM` when it is another day in Almaty than `now`, else '' */
export function formatOtherDay(time: Instant, now: Instant): string {
  const day = almatyToday(new Date(time))
  return day === almatyToday(new Date(now)) ? '' : `${day.slice(8)}.${day.slice(5, 7)}`
}

/** `HH:MM`, on another day than `now` «31.12, 17:30»: a coupon may be good for more than the day of the launch */
export function formatMoment(time: Instant | null | undefined, now: Instant): string {
  const clock = formatClock(time)
  const day = time && clock && formatOtherDay(time, now)
  return day ? `${day}, ${clock}` : clock
}

/**
 * What the server's clock shows now, from its time when the page was made (docs/04 §5.10 item 5). Call it once, on the first
 * render in the browser. A phone whose clock is hours off changes nothing, and the time it sleeps is counted.
 */
export function serverClock(serverTimeAtRender: Instant): () => Date {
  const offset = toMs(serverTimeAtRender) - Date.now()
  return () => new Date(Date.now() + (Number.isNaN(offset) ? 0 : offset))
}

/** What is left on a countdown: «05:09», from an hour on «1:05:09», and more than a day as «26:05:09» */
export function formatLeft(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60]
  return `${hours > 0 ? `${hours}:` : ''}${two(minutes)}:${two(seconds % 60)}`
}
