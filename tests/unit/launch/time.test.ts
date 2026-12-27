import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatClock, formatClockSeconds, formatLeft, formatMoment, serverClock } from '@/features/launch/time'

describe('formatClock: hours and minutes in Almaty', () => {
  it.each([
    ['2026-12-28T06:15:00Z', '11:15'],
    ['2026-12-28T06:15:59.999Z', '11:15'],
    ['2026-12-28T06:15:00.123456+00:00', '11:15'], // as PostgREST writes it
    ['2026-12-28T11:15:00+05:00', '11:15'],
    ['2026-12-27T19:00:00Z', '00:00'], // midnight is 00, never 24
    ['2026-12-27T18:59:00Z', '23:59'],
    ['2026-12-27T22:05:00Z', '03:05'],
    ['2026-07-01T04:00:00Z', '09:00'], // no summer time
  ])('%s → %s', (iso, clock) => {
    expect(formatClock(iso)).toBe(clock)
    expect(formatClock(new Date(iso))).toBe(clock)
  })

  it('does not ask the phone for its time zones: many still have Almaty at UTC+6', () => {
    const intl = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('not here')
    })
    expect(formatClock('2026-12-28T06:15:00Z')).toBe('11:15')
    intl.mockRestore()
  })

  it('is empty for a time that is none, so that a result screen never breaks', () => {
    for (const none of ['', 'soon', '2026-13-40', new Date(Number.NaN), null, undefined])
      expect(formatClock(none)).toBe('')
    expect(formatClockSeconds('')).toBe('')
  })
})

it('formatClockSeconds: the live clock of the card', () => {
  expect(formatClockSeconds('2026-12-28T06:15:07Z')).toBe('11:15:07')
  expect(formatClockSeconds(new Date('2026-12-27T19:00:00.900Z'))).toBe('00:00:00')
})

it.each([
  ['2026-12-28T12:30:00Z', '2026-12-27T19:00:00Z', '17:30'], // midnight in Almaty: the same day already
  ['2026-12-28T12:30:00Z', '2026-12-27T18:59:59Z', '28.12, 17:30'],
  ['2026-12-27T22:32:00Z', '2026-12-27T01:00:00Z', '28.12, 03:32'], // the 27th only in London
  ['2026-12-26T09:00:00Z', '2026-12-28T06:00:00Z', '26.12, 14:00'], // over
  ['2027-01-05T09:00:00Z', '2026-12-31T06:00:00Z', '05.01, 14:00'],
  ['soon', '2026-12-28T06:00:00Z', ''],
  [null, '2026-12-28T06:00:00Z', ''],
])('formatMoment(%s) at %s → «%s»: the date only on another day in Almaty', (time, now, text) => {
  expect(formatMoment(time, now)).toBe(text)
})

it.each([
  [0, '00:00'],
  [9, '00:09'],
  [309, '05:09'],
  [3599, '59:59'],
  [3600, '1:00:00'],
  [3909, '1:05:09'],
  [93_909, '26:05:09'],
])('formatLeft(%i) → «%s»', (seconds, text) => {
  expect(formatLeft(seconds)).toBe(text)
})

describe('serverClock (docs/04 §5.10 item 5)', () => {
  const SERVER = '2026-12-28T06:15:00.000Z'
  afterEach(() => vi.useRealTimers())

  it.each([
    ['right', 0],
    ['two hours slow', -2 * 3_600_000],
    ['two hours fast', 2 * 3_600_000],
    ['on another day', 26 * 3_600_000],
  ])('runs from the time of the server on a phone whose clock is %s', (_, off) => {
    vi.useFakeTimers({ now: Date.parse(SERVER) + off })
    const now = serverClock(SERVER)
    expect(now().toISOString()).toBe(SERVER)
    vi.advanceTimersByTime(90_000)
    expect(now().toISOString()).toBe('2026-12-28T06:16:30.000Z')
  })

  it('counts the time the phone has slept', () => {
    vi.useFakeTimers({ now: Date.parse(SERVER) })
    const now = serverClock(new Date(SERVER))
    vi.setSystemTime(Date.parse(SERVER) + 40 * 60_000) // no timer has run in between
    expect(formatClock(now())).toBe('11:55')
  })

  it('takes the clock of the phone when the page brought no time', () => {
    vi.useFakeTimers({ now: Date.parse(SERVER) })
    expect(serverClock('')().toISOString()).toBe(SERVER)
  })
})
