import { describe, expect, it } from 'vitest'
import { editHackathon, hackathonsList, nearestTeam, sizeRange, timeLeftAfter } from '@/features/hackathons/view'

// The small decisions of the hackathon pages (P4 §6).

describe('hackathonsList', () => {
  const list = (role: 'student' | 'teacher' | 'committee' | 'admin', isStaff = false) =>
    hackathonsList({ role, isStaff, onboarded: true })

  it('is the list that the person has; the others go home', () => {
    expect(list('student')).toBe('/hackathons')
    expect(list('teacher', true)).toBe('/teacher/hackathons')
    expect(list('teacher')).toBe('/teacher') // not confirmed yet: the list would refuse them
    expect(list('committee')).toBe('/committee')
    expect(list('admin')).toBe('/admin')
  })

  it('has a form behind an address of its own', () => {
    expect(editHackathon('h-1')).toBe('/teacher/hackathons?edit=h-1')
  })
})

describe('sizeRange', () => {
  it('names one number when there is no choice', () => {
    expect(sizeRange({ min: 2, max: 5 })).toBe('2–5')
    expect(sizeRange({ min: 3, max: 3 })).toBe('3')
  })
})

describe('nearestTeam', () => {
  const size = { min: 3, max: 5 }
  const teams = (...sizes: number[]) => sizes.map((n) => ({ id: `team of ${n}`, size: n }))

  it('takes the team that needs the fewest changes, and knows in which direction', () => {
    expect(nearestTeam(teams(1, 2, 9), size)).toEqual({ team: { id: 'team of 2', size: 2 }, over: false })
    expect(nearestTeam(teams(1, 6), size)).toEqual({ team: { id: 'team of 6', size: 6 }, over: true })
    expect(nearestTeam(teams(1, 4), size)).toEqual({ team: { id: 'team of 4', size: 4 }, over: false })
  })

  it('has nothing to say to somebody who leads no team, and changes no order', () => {
    expect(nearestTeam([], size)).toBeNull()
    const mine = teams(9, 2)
    nearestTeam(mine, size)
    expect(mine.map((team) => team.size)).toEqual([9, 2])
  })
})

describe('timeLeftAfter', () => {
  const start = { days: 1, hours: 0, minutes: 2 }
  const minutes = (n: number) => n * 60_000

  it('counts down in whole minutes, over the hour and the day', () => {
    expect(timeLeftAfter(start, 0)).toEqual(start)
    expect(timeLeftAfter(start, 59_999)).toEqual(start)
    expect(timeLeftAfter(start, minutes(1))).toEqual({ days: 1, hours: 0, minutes: 1 })
    expect(timeLeftAfter(start, minutes(3))).toEqual({ days: 0, hours: 23, minutes: 59 })
    expect(timeLeftAfter(start, minutes(24 * 60 + 1))).toEqual({ days: 0, hours: 0, minutes: 1 })
  })

  it('is over at zero and stays over', () => {
    expect(timeLeftAfter(start, minutes(24 * 60 + 2))).toBeNull()
    expect(timeLeftAfter(start, minutes(99_999))).toBeNull()
  })

  it('does not gain time when the clock of the device is set back', () => {
    expect(timeLeftAfter(start, -minutes(60))).toEqual(start)
  })
})
