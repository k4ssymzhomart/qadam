// Calendar maths in Almaty time (UTC+5 all year). Pure, so client code may import it; dates people read come from
// src/lib/dates.ts. Every range ends where the next one starts: from ≤ t < to.
export type Instant = Date | string | number
export const toMs = (value: Instant): number => new Date(value).getTime()

export const ALMATY_OFFSET_MIN = 300
const OFFSET = ALMATY_OFFSET_MIN * 60_000

/** The Almaty wall clock, readable through the UTC getters. */
const wall = (d: Date) => new Date(d.getTime() + OFFSET)
/** 00:00 in Almaty; `month` and `day` may overflow. */
const midnight = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day) - OFFSET)

export type DateRange = { from: Date; to: Date }

export function almatyDayStart(d: Date): Date {
  const w = wall(d)
  return midnight(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate())
}

/** Monday 00:00 → the next Monday 00:00 */
export function almatyWeekRange(d: Date): DateRange {
  const w = wall(d)
  const [year, month] = [w.getUTCFullYear(), w.getUTCMonth()]
  const monday = w.getUTCDate() - ((w.getUTCDay() + 6) % 7)
  return { from: midnight(year, month, monday), to: midnight(year, month, monday + 7) }
}

export function almatyMonthRange(d: Date): DateRange {
  const w = wall(d)
  const [year, month] = [w.getUTCFullYear(), w.getUTCMonth()]
  return { from: midnight(year, month, 1), to: midnight(year, month + 1, 1) }
}

/** 1 September 00:00 of the running school year */
export function schoolYearStart(d: Date): Date {
  const w = wall(d)
  return midnight(w.getUTCMonth() >= 8 ? w.getUTCFullYear() : w.getUTCFullYear() - 1, 8, 1)
}

/** The day in Almaty as `<input type="date">` holds it, `YYYY-MM-DD`. In a browser it is only as right as the clock there. */
export const almatyToday = (now: Date = new Date()): string => wall(now).toISOString().slice(0, 10)

/** `YYYY-MM-DD`, and such a day exists: 30 February does not. */
export function isDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const ms = Date.parse(day)
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(day)
}

/** That day from midnight to midnight, for the filters of a query. In UTC: an address turns the «+» of +05:00 into a space. */
export function almatyDayRange(day: string): { from: string; to: string } {
  if (!isDay(day)) throw new RangeError('almatyDayRange: no such day')
  const from = Date.parse(day) - OFFSET
  return { from: new Date(from).toISOString(), to: new Date(from + 24 * 3_600_000).toISOString() }
}

/** The clock on the wall, for the scheduled tasks. `weekday` counts from Sunday, 0. */
export type AlmatyClock = { hour: number; weekday: number; quiet: boolean }

/** Quiet from 22:00 until 08:00, the hours of `private.is_quiet_hours`: nobody is written to then (docs/01 §10.1). */
export function almatyClock(now: Date): AlmatyClock {
  const w = wall(now)
  const hour = w.getUTCHours()
  return { hour, weekday: w.getUTCDay(), quiet: hour >= 22 || hour < 8 }
}
