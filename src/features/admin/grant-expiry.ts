// Suggested «До» of a coordinator grant (P2 §6 GrantSheet). The field stays editable; grant_coordinator decides.
type GrantTarget =
  | { scope: 'school' }
  | { scope: 'initiative'; endsAt: string | null }
  | { scope: 'campaign'; redeemEndsAt: string | null }

const HOUR = 3_600_000
const DAY = 24 * HOUR
const ALMATY = 5 * HOUR // UTC+5 all year, no daylight saving
/** The database refuses more than 366 days. */
const MAX = 366 * DAY

const almaty = (ms: number) => new Date(ms + ALMATY)
/** 23:59 in Almaty on the given calendar day; `day` may overflow the month. */
const endOfDay = (year: number, month: number, day: number) => Date.UTC(year, month, day, 23, 59) - ALMATY

function suggested(target: GrantTarget, now: number): number | null {
  switch (target.scope) {
    case 'school': {
      const today = almaty(now)
      const year = today.getUTCMonth() <= 4 ? today.getUTCFullYear() : today.getUTCFullYear() + 1
      return endOfDay(year, 4, 31)
    }
    case 'initiative': {
      if (!target.endsAt) return null
      const end = almaty(Date.parse(target.endsAt))
      return endOfDay(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() + 1)
    }
    case 'campaign':
      return target.redeemEndsAt ? Date.parse(target.redeemEndsAt) + 2 * HOUR : null
  }
}

export function defaultGrantExpiry(target: GrantTarget, now = new Date()): Date | null {
  const at = suggested(target, now.getTime())
  return at === null || at <= now.getTime() ? null : new Date(Math.min(at, now.getTime() + MAX))
}
