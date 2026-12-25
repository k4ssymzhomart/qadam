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
