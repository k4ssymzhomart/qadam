import { describe, expect, it } from 'vitest'
import { PAGES_MAX, parseProjects, projectsHref, WORKS_PAGE, type ProjectsState } from '@/features/works/feed-state'

const start: ProjectsState = { seg: 'works', chip: 'all', subject: null, page: 1 }

describe('parseProjects', () => {
  it('starts with all works', () => {
    expect(parseProjects({})).toEqual(start)
    expect(WORKS_PAGE).toBe(24)
  })

  it('reads the address', () => {
    expect(parseProjects({ seg: 'works', chip: 'research', subject: 'chemistry', page: '3' })).toEqual({
      seg: 'works',
      chip: 'research',
      subject: 'chemistry',
      page: 3,
    })
  })

  it('takes no notice of what the page did not write', () => {
    for (const params of [
      { seg: 'people' },
      { chip: 'admin' },
      { subject: 'homeroom' },
      { subject: 'химия' },
      { page: '0' },
      { page: '-1' },
      { page: '1.5' },
      { page: '1e9' },
      { page: 'два' },
      { foo: 'bar' },
    ])
      expect(parseProjects(params)).toEqual(start)
  })

  it('takes the first of repeated values and stops at the last page', () => {
    expect(parseProjects({ chip: ['mine', 'all'] }).chip).toBe('mine')
    expect(parseProjects({ page: '999999' }).page).toBe(PAGES_MAX)
  })

  it('keeps the filters of works out of the other segments', () => {
    const params = { chip: 'mine', subject: 'math', page: '2' }
    expect(parseProjects({ ...params, seg: 'teams' })).toEqual({ ...start, seg: 'teams' })
    expect(parseProjects({ ...params, seg: 'hackathons' })).toEqual({ ...start, seg: 'hackathons' })
  })

  it('knows its segment on /hackathons, whatever the address says', () => {
    expect(parseProjects({}, 'hackathons')).toEqual({ ...start, seg: 'hackathons' })
    expect(parseProjects({ seg: 'works', chip: 'mine' }, 'hackathons')).toEqual({ ...start, seg: 'hackathons' })
  })
})

describe('projectsHref', () => {
  it('leaves the defaults out', () => {
    expect(projectsHref(start)).toBe('/projects')
    expect(projectsHref({ ...start, chip: 'mine' })).toBe('/projects?chip=mine')
    expect(projectsHref({ seg: 'works', chip: 'project', subject: 'biology', page: 2 })).toBe(
      '/projects?chip=project&subject=biology&page=2',
    )
    expect(projectsHref({ ...start, seg: 'teams' })).toBe('/projects?seg=teams')
  })

  it('has a page of its own for hackathons', () => {
    expect(projectsHref({ ...start, seg: 'hackathons' })).toBe('/hackathons')
  })

  it('drops filters that the segment does not have', () => {
    expect(projectsHref({ seg: 'teams', chip: 'mine', subject: 'math', page: 3 })).toBe('/projects?seg=teams')
  })

  it('reads back what it wrote', () => {
    for (const seg of ['works', 'teams', 'hackathons'] as const)
      for (const chip of ['all', 'mine', 'project', 'research'] as const)
        for (const subject of [null, 'math'] as const) {
          const state = parseProjects({ seg, chip, subject: subject ?? undefined, page: '2' })
          const url = new URL(projectsHref(state), 'https://example.org')
          const again = parseProjects(
            Object.fromEntries(url.searchParams),
            url.pathname === '/hackathons' ? 'hackathons' : undefined,
          )
          expect(again).toEqual(state)
        }
  })
})
