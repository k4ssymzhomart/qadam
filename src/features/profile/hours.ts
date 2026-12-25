// Volunteer hours of one student (US-VOL-14, F1.2): booked hours count, hours waiting for the curator are shown apart.
import { schoolYearStart, toMs, type Instant } from '@/lib/almaty'
import type { Database } from '@/lib/supabase/types'

/** A row of `hours_ledger`; an adjustment may be negative. */
export type HoursLedgerRow = {
  hours: number
  createdAt: Instant
  /** Start of the action, null when the row no longer has one */
  startsAt: Instant | null
}
export type HoursSignup = {
  status: Database['public']['Enums']['signup_status']
  confirmedAt: string | null
  /** Set for this student by the curator, else null */
  hours: number | null
  /** Hours of the action */
  hoursAwarded: number
}
export type HoursSummary = { schoolYear: number; lifetime: number; pending: number }

/** The database keeps one decimal; sums of binary fractions do not. */
const total = (hours: number[]) => Math.round(hours.reduce((sum, h) => sum + h, 0) * 10) / 10

export function summarizeHours({
  ledger,
  signups,
  now,
}: {
  ledger: readonly HoursLedgerRow[]
  signups: readonly HoursSignup[]
  now: Date
}): HoursSummary {
  // The year of the action, not of its confirmation: a correction in September belongs to the action of May.
  const from = schoolYearStart(now).getTime()
  const waiting = signups.filter((s) => s.status === 'attended' && !s.confirmedAt)
  return {
    schoolYear: total(ledger.filter((row) => toMs(row.startsAt ?? row.createdAt) >= from).map((row) => row.hours)),
    lifetime: total(ledger.map((row) => row.hours)),
    pending: total(waiting.map((s) => s.hours ?? s.hoursAwarded)),
  }
}

/** One line of «Часы волонтёрства», from `getHoursHistory()` */
export type HoursRow = {
  signupId: string
  /** null when the action can no longer be read, e.g. after a change of school, and no certificate names it */
  title: string | null
  /** «19 декабря» */
  dateLabel: string
  /** null for an action without hours */
  hoursLabel: string | null
  confirmed: boolean
  curator: string | null
  /** «Сообщить об ошибке»: once per confirmed row */
  canReport: boolean
  reported: boolean
}
