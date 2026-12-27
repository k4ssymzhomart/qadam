import { describe, expect, it } from 'vitest'
import { always, inTheEvening, onSundayEvening, outsideQuietHours } from '@/features/jobs/gates'
import { almatyClock } from '@/lib/almaty'

/** 27 December 2026 is a Sunday. */
const at = (time: string, day = '2026-12-27') => new Date(`${day}T${time}+05:00`)
const clock = (time: string, day?: string) => almatyClock(at(time, day))

describe('the clock on the wall in Almaty', () => {
  it('is quiet from 22:00 until 08:00', () => {
    expect(['21:59', '22:00', '23:59', '00:00', '07:59', '08:00'].map((time) => clock(time).quiet)).toEqual([
      false,
      true,
      true,
      true,
      true,
      false,
    ])
  })

  it('has the day of Almaty, not that of UTC', () => {
    expect(clock('00:30')).toEqual({ hour: 0, weekday: 0, quiet: true }) // still Saturday in UTC
    expect(clock('23:30', '2026-12-26')).toEqual({ hour: 23, weekday: 6, quiet: true })
    expect(clock('04:59', '2027-01-01')).toEqual({ hour: 4, weekday: 5, quiet: true }) // still last year in UTC
  })
})

describe('the gates of the tasks', () => {
  const open = (gate: typeof always, day?: string) =>
    ['07:59', '08:00', '17:59', '18:00', '21:59', '22:00'].filter((time) => gate(clock(time, day)))

  it('open for the nudges of the staff at 08:00 and close with the quiet hours', () => {
    expect(open(outsideQuietHours)).toEqual(['08:00', '17:59', '18:00', '21:59'])
  })

  it('open for the evening from 18:00 to 21:59', () => {
    expect(open(inTheEvening)).toEqual(['18:00', '21:59'])
  })

  it('open for the digest on Sunday evening only', () => {
    expect(open(onSundayEvening)).toEqual(['18:00', '21:59'])
    expect(open(onSundayEvening, '2026-12-26')).toEqual([])
    expect(open(onSundayEvening, '2026-12-28')).toEqual([])
  })

  it('never close for the housekeeping', () => {
    expect(open(always)).toHaveLength(6)
  })
})
