import { describe, expect, it } from 'vitest'
import { resultHref } from '@/features/search/result-href'
import { SEARCH_SECTIONS, type SearchSection } from '@/features/search/types'
import type { Role } from '@/lib/auth/routes'

const ID = '50000000-0000-4000-a000-000000000001'
/** What `global_search` returns to anybody who is signed in; the address of a person only to a committee */
const urls: Record<SearchSection, string | null> = {
  initiatives: `/volunteer/${ID}`,
  works: `/projects/${ID}`,
  hackathons: `/hackathons/${ID}`,
  teams: `/teams/${ID}`,
  profiles: null,
}
const href = (section: SearchSection, role: Role, url = urls[section]) => resultHref(section, { id: ID, url }, role)

describe('resultHref, every cell of the table in P5 §6.2.10', () => {
  it.each<[SearchSection, Record<Role, string | null>]>([
    [
      'initiatives',
      {
        student: `/volunteer/${ID}`,
        teacher: `/teacher/initiatives/${ID}`,
        school_admin: `/teacher/initiatives/${ID}`,
        committee: `/explore/initiatives/${ID}`,
        admin: `/explore/initiatives/${ID}`,
      },
    ],
    [
      'works',
      {
        student: `/projects/${ID}`,
        teacher: `/teacher/reviews/${ID}`,
        school_admin: `/teacher/reviews/${ID}`,
        committee: `/explore/works/${ID}`,
        admin: `/explore/works/${ID}`,
      },
    ],
    [
      'hackathons',
      {
        student: `/hackathons/${ID}`,
        teacher: `/hackathons/${ID}`,
        school_admin: `/hackathons/${ID}`,
        committee: `/hackathons/${ID}`,
        admin: `/hackathons/${ID}`,
      },
    ],
    ['teams', { student: `/teams/${ID}`, teacher: null, school_admin: null, committee: null, admin: null }],
    ['profiles', { student: null, teacher: null, school_admin: null, committee: null, admin: null }],
  ])('%s', (section, cells) => {
    for (const [role, expected] of Object.entries(cells)) expect(href(section, role as Role)).toBe(expected)
  })

  it('leads staff to the showcase for a public work of another school, which has no review screen here (G13)', () => {
    for (const role of ['teacher', 'school_admin'] as const)
      expect(href('works', role, `/explore/works/${ID}`)).toBe(`/explore/works/${ID}`)
  })

  it('opens a person only for a committee, at the address of the database', () => {
    const url = `/committee/students/${ID}`
    expect(href('profiles', 'committee', url)).toBe(url)
    for (const role of ['student', 'teacher', 'school_admin', 'admin'] as const)
      expect(href('profiles', role, url)).toBeNull()
  })

  it('makes no link out of an address that leaves the app or is missing', () => {
    for (const url of [null, '', '/', '//evil.example/x', 'https://evil.example', 'javascript:alert(1)', '/\\evil'])
      for (const section of SEARCH_SECTIONS) {
        const link = href(section, section === 'profiles' ? 'committee' : 'student', url as string | null)
        expect(link === null || link === `/hackathons/${ID}`).toBe(true)
      }
  })
})
