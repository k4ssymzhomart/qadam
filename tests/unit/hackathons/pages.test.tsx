import { fireEvent, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { act, Suspense } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { HackathonPage } from '@/features/hackathons/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// /hackathons/[id] and /teacher/hackathons for their different readers (P4-S13, S14, S16). What each of them may read is
// decided and tested in the queries; here: what the pages make of it.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error('NOT FOUND')
  },
  usePathname: () => '/hackathons/x',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => router,
}))
let viewer: Record<string, unknown>
let gate: string | null
const requireOnboarded = vi.fn<(options?: object) => Promise<typeof viewer>>(async () => viewer)
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded, staffGate: () => gate }))
const queries = { getHackathonPage: vi.fn(), getHackathonForm: vi.fn(), getTeacherHackathons: vi.fn() }
vi.mock('@/features/hackathons/queries', () => queries)
vi.mock('@/features/hackathons/actions', () => ({}))
vi.mock('@/features/works/actions', () => ({}))
vi.mock('@/features/teams/actions', () => ({}))
vi.mock('@/features/reports/actions', () => ({}))
vi.mock('@/features/onboarding/components/confirm-school', () => ({
  ConfirmSchoolCard: () => <p data-testid="confirm-school-card" />,
}))
vi.mock('@/components/shell/no-access-screen', () => ({
  NoAccess: ({ reason }: { reason: string }) => <p data-testid="no-access">{reason}</p>,
}))
const { default: HackathonScreen, generateMetadata } = await import('@/app/(app)/hackathons/[id]/(hackathon)/page')
const { default: TeacherHackathonsPage, generateMetadata: teacherMetadata } =
  await import('@/app/(app)/(teacher)/teacher/hackathons/page')

const ID = '40000000-0000-4000-a000-000000000001'
const t = ru.hackathons
const maybe = (id: string) => screen.queryAllByTestId(id)[0] ?? null
const words = (id: string) => textOf(maybe(id))

const base = { id: 'me', role: 'student', isStudentMember: true, isStaff: false, isAdmin: false, onboarded: true }
const teacher = { ...base, role: 'teacher', isStudentMember: false, isStaff: true }
const hackathon = (over: Partial<HackathonPage> = {}): HackathonPage => ({
  id: ID,
  title: 'Smart City Hack',
  summary: 'Решения для города',
  description: 'Задача, что сдать и как оценивают',
  status: 'registration_open',
  shownStatus: 'registration_open',
  dates: '20–21 дек.',
  teamSize: { min: 2, max: 4 },
  maxTeams: null,
  teams: 1,
  partners: [],
  stages: [
    { key: 'registration', date: '18 дек., 18:00', state: 'now' },
    { key: 'start', date: '20 дек., 10:00', state: 'next' },
    { key: 'deadline', date: '21 дек., 16:00', state: 'next' },
    { key: 'results', date: null, state: 'next' },
  ],
  state: 'readOnly',
  ownSchool: true,
  registrationFrom: null,
  registrationUntil: '18 дек., 18:00',
  submitUntil: '21 дек., 16:00',
  timeLeft: null,
  myTeam: null,
  ledTeams: [],
  results: [],
  organiser: null,
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  viewer = base
  gate = null
})

describe('/hackathons/[id]', () => {
  const props = (id: string) => ({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) })
  const open = async (over: Partial<HackathonPage> = {}) => {
    queries.getHackathonPage.mockResolvedValue(hackathon(over))
    return renderWithIntl(<ToastProvider>{await HackathonScreen(props(ID))}</ToastProvider>)
  }
  const menu = () => {
    fireEvent.click(screen.getAllByTestId('hackathon-menu')[0]!)
    return screen.getAllByRole('menuitem').map(textOf)
  }

  it('is not found without a hint, and a strange address never reaches the database', async () => {
    await expect(HackathonScreen(props('1 or 1=1'))).rejects.toThrow('NOT FOUND')
    expect(queries.getHackathonPage).not.toHaveBeenCalled()
    queries.getHackathonPage.mockResolvedValue(null)
    await expect(HackathonScreen(props(ID))).rejects.toThrow('NOT FOUND')
    // Nothing of the hackathon in the title of the window
    expect((await generateMetadata()).title).toMatch(/^Хакатон · /)
  })

  it('tells a student of another school who may take part, and nobody else', async () => {
    await open({ ownSchool: false }).then(({ unmount }) => {
      expect(words('hackathon-read-only')).toBe(t.readOnly)
      expect(maybe('hackathon-actions')).toBeNull()
      expect(maybe('organiser-panel')).toBeNull()
      expect(maybe('confirm-school-card')).toBeNull()
      expect(words('hackathon-detail')).toContain('Команды 2–4 человека')
      unmount()
    })
    for (const role of ['committee', 'teacher', 'admin']) {
      viewer = { ...base, role, isStudentMember: false }
      const { unmount } = await open({ ownSchool: false })
      expect(maybe('hackathon-read-only')).toBeNull()
      expect(maybe('hackathon-actions')).toBeNull()
      unmount()
    }
  })

  it('shows somebody whose school has not confirmed them yet the way there', async () => {
    viewer = { ...base, isStudentMember: false }
    await open()
    expect(words('hackathon-read-only')).toBe(t.unconfirmed)
    expect(maybe('confirm-school-card')).not.toBeNull()
  })

  it('and once that opens nothing here any more, only what the others read', async () => {
    viewer = { ...base, isStudentMember: false }
    for (const [state, said] of [
      ['registrationClosed', t.registrationClosed],
      ['running', t.registrationClosed],
      ['judging', ''],
      ['results', t.seeResults],
    ] as const) {
      const { unmount } = await open({ state, results: [{ rank: 1, team: 'Eco Coders' }] })
      expect([state, words('hackathon-actions')]).toEqual([state, said])
      expect(maybe('hackathon-read-only')).toBeNull()
      expect(maybe('confirm-school-card')).toBeNull()
      unmount()
    }
  })

  it('gives students the actions and their team, and organisers the panel', async () => {
    const { unmount } = await open({
      state: 'registered',
      myTeam: {
        id: 'eco',
        name: 'Eco Coders',
        isLead: false,
        members: [{ name: 'Аружан С.', avatar: null }],
        submittedAt: null,
      },
    })
    expect(words('hackathon-actions')).toContain(t.registered)
    expect(words('hackathon-team')).toContain('Eco Coders')
    expect(maybe('organiser-actions')).toBeNull()
    expect(menu()).toEqual([ru.volunteer.detail.shareLink, ru.common.report.button])
    unmount()

    viewer = teacher
    const organiser = await open({ organiser: { teams: [], next: 'in_progress' } })
    expect(maybe('hackathon-actions')).toBeNull()
    expect(words('organiser-panel')).toContain(t.organiser.noTeams)
    expect(maybe('organiser-edit')).not.toBeNull()
    expect(menu()).toEqual([ru.volunteer.detail.shareLink]) // nobody reports what they organise
    organiser.unmount()

    viewer = { ...teacher, role: 'admin', isStaff: false, isAdmin: true }
    await open({ organiser: { teams: [], next: 'in_progress' } })
    expect(maybe('organiser-next-status')).not.toBeNull()
    expect(maybe('organiser-edit')).toBeNull()
  })

  it('names a team that is too small before «Начать», with the number of those whom the school confirms', async () => {
    viewer = teacher
    const small = {
      id: 'eco',
      name: 'Eco Coders',
      members: [
        { name: 'Аружан С.', grade: '10 класс' },
        { name: null, grade: null },
      ],
      size: 1,
      registeredAt: '11 дек., 12:00',
      submittedAt: null,
      belowMin: true,
      submission: null,
    }
    const enough = { ...small, id: 'air', name: 'Air', size: 2, belowMin: false }
    await open({ organiser: { teams: [enough, small], next: 'in_progress' } })
    fireEvent.click(maybe('organiser-next-status')!)
    expect(words('status-small-teams')).toBe('Команды меньше минимума:Eco CodersМеньше минимума: 1 из 2')
  })

  it('gives the organisers «Итоги» from the judging on, and the browser no more of a team than its name (P7-S4)', async () => {
    viewer = teacher
    const team = {
      id: 'eco',
      name: 'Eco Coders',
      members: [
        { name: 'Аружан С.', grade: '10 класс' },
        { name: null, grade: null },
      ],
      size: 1,
      registeredAt: '11 дек., 12:00',
      submittedAt: '20 дек., 17:42',
      belowMin: false,
      submission: null,
    }
    const organiser = { teams: [team, { ...team, id: 'air', name: 'Air', submittedAt: null }], next: null }
    for (const status of ['in_progress', 'judging', 'finished'] as const) {
      const { unmount } = await open({ status, organiser, results: [] })
      const there = [maybe('organiser-places'), maybe('organiser-finish'), maybe('organiser-results')]
      expect([status, ...there.map(Boolean)]).toEqual([
        status,
        status !== 'in_progress',
        status === 'judging',
        status === 'finished',
      ])
      // One heading «Панель организатора», whichever block comes first
      expect(words('organiser-panel').split(t.organiser.title)).toHaveLength(2)
      unmount()
    }
    await open({ status: 'judging', organiser })
    fireEvent.click(maybe('organiser-place-1')!)
    const choice = () => screen.getAllByRole<HTMLInputElement>('radio').map(({ value, disabled }) => [value, disabled])
    expect(choice()).toEqual([
      ['', false],
      ['eco', false],
      ['air', true],
    ])
    fireEvent.click(maybe('organiser-finish')!)
    // The second of the team is not confirmed by the school
    expect(words('organiser-finish-sheet')).toContain('1 участник останется без грамоты')
  })

  it('no places for whoever only reads', async () => {
    viewer = teacher
    await open({ status: 'judging', shownStatus: 'judging', organiser: null })
    expect(maybe('organiser-places')).toBeNull()
  })

  it('shows «Скоро» while the registration waits for its window, and says that a place is gone', async () => {
    const { unmount } = await open({ state: 'soon', shownStatus: 'announced', registrationFrom: '16 дек., 10:00' })
    expect(words('hackathon-status')).toBe(t.status.announced)
    expect(words('hackathon-actions')).toContain('Регистрация с 16 дек., 10:00')
    unmount()
    await open({ state: 'registrationClosed', maxTeams: 1, teams: 1 })
    expect(words('hackathon-registration-closed')).toBe(ru.errors.hackathon_full)
  })

  it('goes back to the page before, or to the list for whoever came by a link', async () => {
    await open()
    fireEvent.click(screen.getAllByRole('button', { name: ru.ui.back })[0]!)
    expect(router.push).toHaveBeenCalledWith('/hackathons')
    ;(window as unknown as { navigation: object }).navigation = { canGoBack: true }
    fireEvent.click(screen.getAllByRole('button', { name: ru.ui.back })[0]!)
    expect(router.back).toHaveBeenCalledOnce()
    delete (window as unknown as { navigation?: object }).navigation
  })
})

describe('/teacher/hackathons', () => {
  const open = async (search: Record<string, string> = {}) => {
    const ui = await TeacherHackathonsPage({
      params: Promise.resolve({}),
      searchParams: Promise.resolve(search),
    })
    // The builder is a server component of its own
    await act(
      async () =>
        void renderWithIntl(
          <ToastProvider>
            <Suspense>{ui}</Suspense>
          </ToastProvider>,
        ),
    )
  }

  it('is closed to everybody but the verified staff, also behind the addresses of the form', async () => {
    for (const reason of ['role', 'teacher-pending']) {
      gate = reason
      for (const search of [{}, { new: '1' }, { edit: ID }] as Record<string, string>[]) {
        await open(search)
        expect(textOf(screen.getAllByTestId('no-access').at(-1))).toBe(reason)
      }
    }
    expect(requireOnboarded).toHaveBeenCalledWith({ roleHint: 'teacher' })
    for (const query of Object.values(queries)) expect(query).not.toHaveBeenCalled()
  })

  it('lists the hackathons of the school, or offers the first one', async () => {
    viewer = teacher
    queries.getTeacherHackathons.mockResolvedValue([])
    await open()
    expect(words('teacher-hackathons-empty')).toContain(t.teacherEmptyTitle)
    expect(screen.getAllByTestId('hb-new').map((link) => link.getAttribute('href'))).toEqual([
      '/teacher/hackathons?new=1',
    ])
    queries.getTeacherHackathons.mockResolvedValue([
      { id: 'h-1', href: '/hackathons/h-1', title: 'Smart City', status: 'in_progress', dates: '20–21 дек.', teams: 3 },
    ])
    await open()
    const row = maybe('teacher-hackathon')!
    expect(row.dataset.id).toBe('h-1')
    expect(textOf(row)).toContain('Smart City')
    expect(textOf(row)).toContain(t.status.in_progress)
    expect(textOf(row)).toContain('Команд: 3')
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/hackathons/h-1')
    // `EventsSegments` dims the panel behind its row until the other half is here
    expect(screen.getAllByRole('tablist')[0]!.parentElement!.nextElementSibling).toBe(
      screen.getAllByRole('tabpanel')[0],
    )
  })

  it('names the page by what it shows, never by the hackathon', async () => {
    const title = async (search: Record<string, string>) =>
      String((await teacherMetadata({ params: Promise.resolve({}), searchParams: Promise.resolve(search) })).title)
    expect(await title({})).toMatch(new RegExp(`^${ru.nav.events} · `))
    expect(await title({ new: '1' })).toMatch(/^Новый хакатон · /)
    expect(await title({ edit: ID })).toMatch(/^Изменить хакатон · /)
  })
})
