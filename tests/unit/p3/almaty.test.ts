import { describe, expect, it } from 'vitest'
import {
  ALMATY_OFFSET_MIN,
  almatyDayRange,
  almatyDayStart,
  almatyMonthRange,
  almatyToday,
  almatyWeekRange,
  isDay,
  schoolYearStart,
} from '@/lib/almaty'

const at = (local: string) => new Date(`${local}+05:00`)
const iso = (d: Date) => d.toISOString()

describe('Almaty calendar maths (P3 §5.8)', () => {
  it('is UTC+5', () => expect(ALMATY_OFFSET_MIN).toBe(300))

  it('finds the start of the day', () => {
    expect(iso(almatyDayStart(at('2026-12-19T10:00:00')))).toBe('2026-12-18T19:00:00.000Z')
    expect(iso(almatyDayStart(at('2026-12-19T00:00:00')))).toBe('2026-12-18T19:00:00.000Z')
    expect(iso(almatyDayStart(at('2026-12-19T23:59:59')))).toBe('2026-12-18T19:00:00.000Z')
    // 02:00 in Almaty is still the day before in UTC
    expect(iso(almatyDayStart(new Date('2026-12-18T21:00:00Z')))).toBe('2026-12-18T19:00:00.000Z')
  })

  it('agrees with Intl on every hour of a year', () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' })
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Almaty',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    for (let ms = Date.parse('2026-08-31T00:30:00Z'); ms < Date.parse('2027-09-02T00:00:00Z'); ms += 3_600_000) {
      const start = almatyDayStart(new Date(ms))
      expect(day.format(start)).toBe(day.format(new Date(ms)))
      expect(time.format(start)).toBe('00:00')
    }
  })

  it('takes the week from Monday 00:00 to the next Monday 00:00', () => {
    const week = { from: at('2026-12-14T00:00:00'), to: at('2026-12-21T00:00:00') }
    expect(almatyWeekRange(at('2026-12-14T00:00:00'))).toEqual(week)
    expect(almatyWeekRange(at('2026-12-16T12:00:00'))).toEqual(week)
    expect(almatyWeekRange(at('2026-12-20T23:30:00'))).toEqual(week) // Sunday
    expect(almatyWeekRange(at('2026-12-21T00:10:00')).from).toEqual(week.to) // Monday
  })

  it('takes the whole month, December and February included', () => {
    expect(almatyMonthRange(at('2026-12-31T23:30:00'))).toEqual({
      from: at('2026-12-01T00:00:00'),
      to: at('2027-01-01T00:00:00'),
    })
    expect(almatyMonthRange(at('2028-02-29T00:10:00'))).toEqual({
      from: at('2028-02-01T00:00:00'),
      to: at('2028-03-01T00:00:00'),
    })
  })

  it('starts the school year on 1 September', () => {
    expect(schoolYearStart(at('2026-08-31T23:59:00'))).toEqual(at('2025-09-01T00:00:00'))
    expect(schoolYearStart(at('2026-09-01T00:00:00'))).toEqual(at('2026-09-01T00:00:00'))
    expect(schoolYearStart(at('2026-09-01T00:01:00'))).toEqual(at('2026-09-01T00:00:00'))
    expect(schoolYearStart(at('2027-01-15T12:00:00'))).toEqual(at('2026-09-01T00:00:00'))
  })

  it('names the day: at 19:00 UTC the next one has begun in Almaty (P5 §5.8)', () => {
    expect(almatyToday(new Date('2026-12-18T18:59:59.999Z'))).toBe('2026-12-18')
    expect(almatyToday(new Date('2026-12-18T19:00:00Z'))).toBe('2026-12-19')
    expect(almatyToday(at('2026-08-31T23:59:59'))).toBe('2026-08-31')
    expect(almatyToday(at('2026-09-01T00:00:00'))).toBe('2026-09-01')
    expect(almatyToday(new Date('2026-12-31T19:00:00Z'))).toBe('2027-01-01')
    expect(almatyToday(new Date('2028-02-28T19:00:00Z'))).toBe('2028-02-29')
    expect(almatyToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('takes a day from midnight to midnight, in a form that a filter of an address can hold', () => {
    expect(almatyDayRange('2026-12-19')).toEqual({ from: '2026-12-18T19:00:00.000Z', to: '2026-12-19T19:00:00.000Z' })
    expect(almatyDayRange('2026-08-31').to).toBe(almatyDayRange('2026-09-01').from)
    expect(almatyDayRange('2026-12-31').to).toBe('2026-12-31T19:00:00.000Z')
    for (const moment of ['2026-12-18T18:59:59.999Z', '2026-12-18T19:00:00Z', '2027-01-01T00:00:00+05:00']) {
      const { from, to } = almatyDayRange(almatyToday(new Date(moment)))
      expect(from).toBe(iso(almatyDayStart(new Date(moment))))
      expect(Date.parse(from) <= Date.parse(moment) && Date.parse(moment) < Date.parse(to)).toBe(true)
    }
  })

  it('knows which days exist', () => {
    for (const day of ['2026-12-19', '2028-02-29', '2026-08-31']) expect(isDay(day)).toBe(true)
    for (const day of [
      '',
      '2026-02-30',
      '2027-02-29',
      '2026-13-01',
      '2026-1-1',
      '19.12.2026',
      '2026-12-19T10:00',
      ' 2026-12-19',
    ])
      expect(isDay(day)).toBe(false)
    expect(() => almatyDayRange('2026-02-30')).toThrow(RangeError)
  })
})
