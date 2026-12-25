import { describe, expect, it } from 'vitest'
import { summarizeHours, type HoursLedgerRow, type HoursSignup } from '@/features/profile/hours'

const now = new Date('2026-12-19T10:00:00+05:00')
const booked = (hours: number, day: string, over: Partial<HoursLedgerRow> = {}): HoursLedgerRow => ({
  hours,
  startsAt: `${day}T10:00:00+05:00`,
  createdAt: `${day}T18:00:00+05:00`,
  ...over,
})
const signup = (over: Partial<HoursSignup> = {}): HoursSignup => ({
  status: 'attended',
  confirmedAt: null,
  hours: null,
  hoursAwarded: 3,
  ...over,
})
const sum = (ledger: HoursLedgerRow[], signups: HoursSignup[] = []) => summarizeHours({ ledger, signups, now })

describe('summarizeHours', () => {
  it('is zero for a new student', () => {
    expect(sum([])).toEqual({ schoolYear: 0, lifetime: 0, pending: 0 })
  })
  it('separates this school year from the whole time', () => {
    expect(sum([booked(3, '2026-10-01'), booked(2, '2026-09-01'), booked(4, '2026-05-20')])).toEqual({
      schoolYear: 5,
      lifetime: 9,
      pending: 0,
    })
  })
  it('counts an action in the year it took place, not in the year it was confirmed', () => {
    expect(sum([booked(3, '2026-08-31', { createdAt: '2026-09-02T10:00:00+05:00' })]).schoolYear).toBe(0)
    // midnight in Almaty, still 31 August in UTC
    expect(sum([booked(3, '2026-09-01', { startsAt: '2026-08-31T19:00:00Z' })]).schoolYear).toBe(3)
  })
  it('falls back to the day of the entry when the action is gone', () => {
    expect(sum([booked(3, '2026-10-01', { startsAt: null }), booked(1, '2026-03-01', { startsAt: null })])).toEqual({
      schoolYear: 3,
      lifetime: 4,
      pending: 0,
    })
  })
  it('includes adjustments, up and down', () => {
    expect(sum([booked(3, '2026-10-01'), booked(-1.5, '2026-10-01'), booked(0.5, '2026-10-01')])).toEqual({
      schoolYear: 2,
      lifetime: 2,
      pending: 0,
    })
  })
  it('keeps one decimal exact', () => {
    expect(sum([booked(0.1, '2026-10-01'), booked(0.2, '2026-10-01')]).lifetime).toBe(0.3)
    expect(sum([], [signup({ hours: 0.1 }), signup({ hours: 0.2 })]).pending).toBe(0.3)
  })
  it('never counts pending hours in the totals', () => {
    expect(sum([booked(3, '2026-10-01')], [signup(), signup({ hours: 1.5 })])).toEqual({
      schoolYear: 3,
      lifetime: 3,
      pending: 4.5,
    })
  })
  it('only an unconfirmed attendance is pending', () => {
    expect(
      sum(
        [],
        [
          signup({ confirmedAt: '2026-12-01T00:00:00Z' }),
          signup({ status: 'registered' }),
          signup({ status: 'waitlisted' }),
          signup({ status: 'no_show' }),
          signup({ status: 'cancelled' }),
          signup({ hours: 0 }),
        ],
      ).pending,
    ).toBe(0)
  })
})
