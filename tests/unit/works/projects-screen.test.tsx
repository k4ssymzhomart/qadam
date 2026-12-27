import { cleanup, screen, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { HackathonCardItem } from '@/features/hackathons/types'
import type { TeamCallItem } from '@/features/teams/types'
import { parseProjects } from '@/features/works/feed-state'
import type { WorkCardItem } from '@/features/works/types'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// What /projects and /hackathons show for each segment and chip, and which button is the ink one (docs/02 §7.9, §7.33).
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/projects',
  useRouter: () => router,
}))
const works = { getWorksFeed: vi.fn(), getCallWorks: vi.fn() }
vi.mock('@/features/works/queries', () => works)
const getTeamsFeed = vi.fn()
vi.mock('@/features/teams/queries', () => ({ getTeamsFeed }))
const getHackathonCards = vi.fn()
vi.mock('@/features/hackathons/queries', () => ({ getHackathonCards }))
vi.mock('@/features/teams/actions', () => ({ createTeamCall: vi.fn() }))
vi.mock('@/features/onboarding/actions', () => ({ submitSchoolJoinCode: vi.fn() }))

const { ProjectsScreen } = await import('@/features/works/components/projects-screen')

const work = (id: string, over: Partial<WorkCardItem> = {}): WorkCardItem => ({
  id,
  href: `/projects/${id}`,
  type: 'project',
  title: `Работа ${id}`,
  subject: 'Химия',
  coverUrl: null,
  author: 'Дана О.',
  status: null,
  meta: null,
  wanted: null,
  ...over,
})
const team = (id: string, state: TeamCallItem['state']): TeamCallItem => ({
  id,
  href: `/teams/${id}`,
  name: `Команда ${id}`,
  roles: [],
  members: 1,
  max: 4,
  state,
})
const hackathon: HackathonCardItem = {
  id: 'h-1',
  href: '/hackathons/h-1',
  title: 'Smart City Hack',
  summary: null,
  status: 'registration_open',
  dates: '20–21 дек.',
  teamSize: { min: 2, max: 4 },
  registrationUntil: null,
  partners: [],
  teams: null,
}

const member = { id: 'me', role: 'student', isStudentMember: true, membershipDeclined: false } as Viewer
const limited = { ...member, isStudentMember: false } as Viewer
const show = async (query = '', viewer = member) => {
  const state =
    query === 'hackathons'
      ? parseProjects({}, 'hackathons')
      : parseProjects(Object.fromEntries(new URLSearchParams(query)))
  renderWithIntl(<ToastProvider>{await ProjectsScreen({ viewer, state })}</ToastProvider>)
}
const maybe = (id: string) => screen.queryByTestId(id)
/** The black buttons on the page; a closed sheet has one of its own */
const ink = () =>
  [...screen.getByTestId('projects-page').querySelectorAll<HTMLElement>('[data-variant="ink"]')]
    .filter((one) => !one.closest('dialog:not([open])'))
    .map((one) => one.dataset.testid)

beforeEach(() => {
  vi.clearAllMocks()
  works.getWorksFeed.mockResolvedValue({ items: [], more: false })
  works.getCallWorks.mockResolvedValue([])
  getTeamsFeed.mockResolvedValue({ mine: [], open: [] })
  getHackathonCards.mockResolvedValue([])
})

it('has one title, and each card is an item of a list with a heading under it', async () => {
  works.getWorksFeed.mockResolvedValue({ items: [work('a'), work('b')], more: true })
  await show()
  expect(screen.getAllByRole('heading', { level: 1 }).map(textOf)).toEqual([ru.projects.title])
  const list = within(screen.getByTestId('projects-list'))
  expect(list.getAllByRole('heading', { level: 2 }).map(textOf)).toEqual(['Работа a', 'Работа b'])
  expect(list.getAllByTestId('work-card')).toHaveLength(2)
  expect(textOf(screen.getByTestId('projects-list'))).toContain('Дана О.')
  expect([maybe('projects-more') !== null, ink()]).toEqual([true, ['projects-new']])
})

it('«Мои» shows a status instead of the author', async () => {
  works.getWorksFeed.mockResolvedValue({ items: [work('a', { status: 'needs_revision', author: null })], more: false })
  await show('chip=mine')
  const card = textOf(screen.getByTestId('work-card'))
  expect(card).toContain(ru.projects.status.needs_revision)
  expect(card).not.toMatch(/Проверено школой|Автор скрыт/)
})

describe('«Мои» from 1200 px (docs/02 §7.9)', () => {
  const mine = [
    work('a', { status: 'needs_revision', author: null, updated: '27 дек.' }),
    work('b', { type: 'research', status: 'reviewed', author: null, updated: '3 дек.' }),
  ]

  it('is a table: title, type, status and when it last moved', async () => {
    works.getWorksFeed.mockResolvedValue({ items: mine, more: false })
    await show('chip=mine')
    const table = within(screen.getByTestId('my-works-table'))
    const t = ru.projects
    expect(table.getByRole('table', { name: ru.home.myWorks })).not.toBeNull()
    expect(table.getAllByRole('columnheader').map(textOf)).toEqual([
      t.table.title,
      t.table.type,
      t.table.status,
      t.table.updated,
    ])
    const rows = table.getAllByTestId('my-works-row')
    expect(rows.map((row) => row.dataset.id)).toEqual(['a', 'b'])
    expect(rows.map((row) => [...row.children].map(textOf))).toEqual([
      ['Работа a', t.type.project, t.status.needs_revision, '27 дек.'],
      ['Работа b', t.type.research, t.status.reviewed, '3 дек.'],
    ])
    expect(table.getByRole('link', { name: 'Работа a' }).getAttribute('href')).toBe('/projects/a')
  })

  it('stands in the place of the cards, never next to them; other lists stay cards', async () => {
    works.getWorksFeed.mockResolvedValue({ items: mine, more: false })
    await show('chip=mine')
    expect(screen.getByTestId('my-works-table').className).toMatch(/(^| )hidden lg:block( |$)/)
    expect(screen.getAllByTestId('work-card')[0]!.closest('ul')!.className).toContain('lg:hidden')
    cleanup()
    await show('chip=project')
    expect(maybe('my-works-table')).toBeNull()
    expect(screen.getAllByTestId('work-card')[0]!.closest('ul')!.className).not.toContain('lg:hidden')
  })
})

describe('nothing to show: words of its own and one ink button', () => {
  it.each([
    ['', 'projects-all-empty', ['projects-new']],
    ['chip=mine', 'projects-mine-empty', ['projects-new-empty']],
    ['chip=project', 'projects-nothing-found', ['projects-new']],
    ['chip=mine&subject=art', 'projects-nothing-found', ['projects-new']],
    ['subject=art', 'projects-nothing-found', ['projects-new']],
    ['seg=teams', 'teams-empty', ['teamcall-open']],
    ['hackathons', 'hackathons-empty', ['projects-new']],
  ])('%s: %s', async (query, id, button) => {
    await show(query)
    expect(within(screen.getByTestId('projects-list')).getByTestId(id)).not.toBeNull()
    expect(ink()).toEqual(button)
  })
})

describe('«Команды» (P4-S9)', () => {
  it('mine come first; the call can be for one of my works', async () => {
    getTeamsFeed.mockResolvedValue({ mine: [team('m', 'member')], open: [team('o', 'open')] })
    works.getCallWorks.mockResolvedValue([{ id: 'w-1', title: 'Умная теплица' }])
    await show('seg=teams')
    expect(screen.getAllByTestId('team-call-card').map(({ dataset }) => dataset.id)).toEqual(['m', 'o'])
    expect(within(screen.getByTestId('teams-mine')).getByRole('heading', { level: 2 }).textContent).toBe(ru.teams.mine)
    expect(ink()).toEqual(['projects-new'])
  })

  it('without teams of my own there is no such section; without calls it says so', async () => {
    getTeamsFeed.mockResolvedValue({ mine: [], open: [team('o', 'open')] })
    await show('seg=teams')
    expect(maybe('teams-mine')).toBeNull()
    getTeamsFeed.mockResolvedValue({ mine: [team('m', 'member')], open: [] })
    await show('seg=teams')
    expect(textOf(screen.getAllByTestId('teams-open').at(-1))).toContain(ru.teams.empty)
  })
})

it('«Хакатоны» are cards that lead to their page', async () => {
  getHackathonCards.mockResolvedValue([hackathon])
  await show('hackathons')
  expect(screen.getByRole('link', { name: 'Smart City Hack' }).getAttribute('href')).toBe('/hackathons/h-1')
  expect(maybe('projects-chips')).toBeNull()
})

describe('without a confirmed school', () => {
  it('asks for the code above the segments and reads no works for a call', async () => {
    await show('seg=teams', limited)
    const card = screen.getByTestId('confirm-school-card')
    expect(textOf(card)).toContain(ru.projects.verifyBody)
    expect(card.compareDocumentPosition(screen.getByRole('tablist')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(works.getCallWorks).not.toHaveBeenCalled()
    expect(screen.getByTestId('projects-new').getAttribute('href')).toBeNull() // the code first
  })

  it('a member sees no such card', async () => {
    await show()
    expect(maybe('confirm-school-card')).toBeNull()
  })
})
