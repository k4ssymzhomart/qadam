import { describe, expect, it } from 'vitest'
import { sectionsFor, seesPeople } from '@/features/search/sections'

// P5-S14, §0 item 2: who has which chip. «Люди» never for a student (N9), and no teams for a committee: none would open.
const viewer = (role: 'student' | 'teacher' | 'school_admin' | 'committee' | 'admin', confirmed = true) => ({
  role,
  isStaff: confirmed && (role === 'teacher' || role === 'school_admin'),
  isCommittee: confirmed && role === 'committee',
  isAdmin: role === 'admin',
})
const COMMON = ['initiatives', 'works', 'hackathons', 'teams']

describe('the sections of the search', () => {
  it.each([
    ['a student', viewer('student'), COMMON],
    ['a teacher whom nobody has confirmed', viewer('teacher', false), COMMON],
    ['a teacher', viewer('teacher'), [...COMMON, 'profiles']],
    ['a deputy head', viewer('school_admin'), [...COMMON, 'profiles']],
    ['a committee', viewer('committee'), ['initiatives', 'works', 'hackathons', 'profiles']],
    ['an administrator', viewer('admin'), [...COMMON, 'profiles']],
  ])('of %s', (_, who, sections) => {
    expect(sectionsFor(who)).toEqual(sections)
    expect(seesPeople(who)).toBe(sections.includes('profiles'))
  })
})
