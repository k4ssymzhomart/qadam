// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildReminders, isRemindedTwoHoursAhead, startsFor } from '@/features/jobs/reminders'

const at = (time: string, day = '2026-12-27') => new Date(`${day}T${time}+05:00`)
const range = (window: 'day_before' | '2h', now: Date) => {
  const { from, to } = startsFor(window, now)
  return (start: Date) => start >= from && start < to
}

describe('the evening before', () => {
  it('is about tomorrow from midnight to midnight, at any hour of the evening', () => {
    for (const time of ['18:00', '21:59']) {
      const isDue = range('day_before', at(time))
      expect(isDue(at('23:59', '2026-12-27'))).toBe(false)
      expect(isDue(at('00:00', '2026-12-28'))).toBe(true)
      expect(isDue(at('23:59', '2026-12-28'))).toBe(true)
      expect(isDue(at('00:00', '2026-12-29'))).toBe(false)
    }
  })

  it('knows the end of a month and of the year', () => {
    expect(range('day_before', at('18:00', '2026-11-30'))(at('09:00', '2026-12-01'))).toBe(true)
    expect(range('day_before', at('18:00', '2026-12-31'))(at('09:00', '2027-01-01'))).toBe(true)
    expect(range('day_before', at('18:00', '2027-02-28'))(at('09:00', '2027-03-01'))).toBe(true)
  })
})

describe('two hours ahead', () => {
  it('reaches from two hours to the next tick', () => {
    const isDue = range('2h', at('12:00'))
    expect(['13:29', '14:00', '14:14', '14:15'].map((start) => isDue(at(start)))).toEqual([false, true, true, false])
  })

  it('leaves no start out, whether the ticks come in time, late or not at all', () => {
    const starts = Array.from({ length: 24 * 12 }, (_, i) => new Date(at('00:00').getTime() + i * 5 * 60_000))
    const missedBy = (ticks: Date[]) => {
      const open = ticks.filter((tick) => tick >= at('08:00') && tick < at('22:00'))
      return starts
        .filter((start) => isRemindedTwoHoursAhead(start.toISOString()))
        .filter((start) => start < at('23:30')) // the next day's ticks see to the rest
        .filter((start) => !open.some((tick) => range('2h', tick)(start)))
    }
    const quarters = Array.from({ length: 24 * 4 }, (_, i) => at('00:00').getTime() + i * 15 * 60_000)
    expect(missedBy(quarters.map((ms) => new Date(ms + 7_000)))).toEqual([]) // 08:00:07 still reminds of 10:00
    expect(missedBy(quarters.map((ms, i) => new Date(ms + ((i * 7) % 15) * 60_000)))).toEqual([]) // the jitter of a free plan
    expect(missedBy(quarters.filter((_, i) => i % 2 === 0).map((ms) => new Date(ms + 7_000)))).toEqual([]) // every second one lost
  })

  it('stays silent when it would fall into the quiet hours', () => {
    const reminded = (start: string, day?: string) => isRemindedTwoHoursAhead(at(start, day).toISOString())
    expect(['09:45', '10:00', '23:59'].map((start) => reminded(start))).toEqual([false, true, true])
    expect(['00:00', '09:59'].map((start) => reminded(start, '2026-12-28'))).toEqual([false, false])
  })
})

describe('who is reminded', () => {
  const start = at('14:00').toISOString()
  const park = { id: 'park', title: 'Уборка парка', starts_at: start, location: 'Парк' }
  const entry = (user_id: string, joined = at('09:00', '2026-12-20'), initiatives = park) => ({
    user_id,
    status_changed_at: joined.toISOString(),
    initiatives,
  })
  const told = (user_id: string, window: string, initiative_id = 'park') => ({
    user_id,
    payload: { initiative_id, window },
  })

  it('is everybody in the list, in one row per action', () => {
    const online = { ...park, id: 'online', location: null as never }
    const reminders = buildReminders('2h', [entry('a'), entry('b'), entry('a', undefined, online)], [])
    expect(reminders).toEqual([
      {
        userIds: ['a', 'b'],
        payload: { initiative_id: 'park', title: 'Уборка парка', starts_at: start, location: 'Парк', window: '2h' },
      },
      {
        userIds: ['a'],
        payload: { initiative_id: 'online', title: 'Уборка парка', starts_at: start, location: null, window: '2h' },
      },
    ])
  })

  it('is nobody who has had this very reminder', () => {
    const before = [told('a', '2h'), told('b', 'day_before'), told('c', '2h', 'other'), { user_id: 'd', payload: null }]
    const [reminder] = buildReminders(
      '2h',
      ['a', 'b', 'c', 'd'].map((id) => entry(id)),
      before,
    )
    expect(reminder!.userIds).toEqual(['b', 'c', 'd'])
  })

  it('is nobody who joined less than two hours before the start', () => {
    const late = entry('late', at('12:01'))
    expect(buildReminders('2h', [late, entry('early', at('12:00'))], [])[0]!.userIds).toEqual(['early'])
    expect(buildReminders('day_before', [late], [])[0]!.userIds).toEqual(['late'])
  })
})
