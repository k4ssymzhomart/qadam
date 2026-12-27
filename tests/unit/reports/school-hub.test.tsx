import { screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { renderToReadableStream } from 'react-dom/server.browser'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { inIntl } from '../render'

// The hub of the school's deputy head (docs/02 §7.34): which of its five views opens, and for whom.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/teacher/school',
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
const deputy = { id: 'me', role: 'school_admin', schoolId: 'binom', isStaff: true, isSchoolAdmin: true }
let viewer: Partial<Viewer>
vi.mock('@/lib/auth/viewer', () => ({
  requireOnboarded: async () => viewer,
  staffGate: ({ isStaff, role }: Viewer) => (isStaff ? null : role === 'teacher' ? 'teacherUnverified' : 'wrongRole'),
}))
vi.mock('@/components/shell/no-access-screen', () => ({
  NoAccess: ({ reason }: { reason: string }) => <p data-testid="no-access">{reason}</p>,
}))
const people = { getWaitingCounts: vi.fn() }
const list = (): never[] => []
vi.mock('@/features/admin/queries', () => ({
  ...people,
  findStudents: async () => ({ students: [], more: false }),
  getGrantOptions: async () => ({}),
  getGrants: async () => list(),
  getStudentQueues: async () => ({ waiting: [], consent: [] }),
  getTeachers: async () => list(),
}))
const view = (name: string) =>
  function View() {
    return <p data-testid="panel">{name}</p>
  }
vi.mock('@/features/admin/components/teachers-view', () => ({ TeachersView: view('teachers') }))
vi.mock('@/features/admin/components/students-view', () => ({ StudentsView: view('students') }))
vi.mock('@/features/admin/components/coordinators-view', () => ({ CoordinatorsView: view('coordinators') }))
vi.mock('@/features/reports/components/reports-view', () => ({ ReportsView: view('reports') }))
vi.mock('@/features/launch/components/admin/school-campaigns', () => ({ SchoolCampaigns: view('campaigns') }))
const getCampaignList = vi.fn(async () => list())
vi.mock('@/features/launch/queries', () => ({ getCampaignList }))
vi.mock('@/features/stats/components/stats-view', () => ({ StatsView: view('stats') }))
const reports = { countReported: vi.fn(), getReportQueue: vi.fn(async () => list()) }
vi.mock('@/features/reports/queries', () => reports)
const getSchoolStats = vi.fn(async () => ({}))
vi.mock('@/features/stats/queries', () => ({ getSchoolStats }))

const { default: SchoolPage } = await import('@/app/(app)/(teacher)/teacher/school/page')

type Waiting = { teachers?: number; students?: number; consent?: number; reports?: number }
/** As the server draws it: the panel is an async component of its own */
async function open(asked?: string, { reports: reported = 0, ...waiting }: Waiting = {}) {
  people.getWaitingCounts.mockResolvedValue({ teachers: 0, students: 0, consent: 0, ...waiting })
  reports.countReported.mockResolvedValue(reported)
  const page = await SchoolPage({
    params: Promise.resolve({}),
    searchParams: Promise.resolve(asked === undefined ? {} : { view: asked }),
  })
  document.body.innerHTML = await new Response(await renderToReadableStream(inIntl(page))).text()
  return screen.queryByTestId('panel')?.textContent
}
const chips = () =>
  [...document.querySelectorAll<HTMLElement>('[data-testid^="school-view-"]')].map((chip) => chip.textContent)

beforeEach(() => {
  viewer = deputy as Partial<Viewer>
  vi.clearAllMocks()
})

describe('the views', () => {
  it('stand in one row, with the number of what waits', async () => {
    await open('stats', { teachers: 2, students: 3, consent: 1, reports: 5 })
    const t = ru.teacher.school
    expect(chips()).toEqual([`${t.teachers}2`, `${t.students}4`, t.coordinators, `${t.reports}5`, t.stats, t.campaigns])
  })

  it.each(['teachers', 'students', 'coordinators', 'reports', 'stats', 'campaigns'])(
    '?view=%s opens it',
    async (asked) => {
      expect(await open(asked, { students: 1, teachers: 1, reports: 1 })).toBe(asked)
    },
  )

  it.each([
    ['nothing waits', {}, 'students'],
    ['only a complaint waits', { reports: 1 }, 'reports'],
    ['a teacher and a complaint wait', { teachers: 1, reports: 1 }, 'teachers'],
    ['a consent, a teacher and a complaint wait', { consent: 1, teachers: 1, reports: 1 }, 'students'],
  ])('without ?view=, %s: %s leads to %s', async (_name, waiting, first) => {
    // The address names the list from then on: after a decision it is still the same one
    for (const asked of [undefined, 'nonsense'])
      await expect(open(asked, waiting)).rejects.toThrow(`REDIRECT /teacher/school?view=${first}`)
  })

  it('reads the queue and the numbers only for the view that shows them', async () => {
    await open('students', { reports: 1 })
    expect(reports.getReportQueue).not.toHaveBeenCalled()
    expect(getSchoolStats).not.toHaveBeenCalled()
    expect(getCampaignList).not.toHaveBeenCalled()
    await open('stats')
    expect(getSchoolStats.mock.calls).toEqual([['binom']])
  })
})

it('is for the school_admin of a school alone, whatever the address asks for', async () => {
  for (const [who, reason] of [
    [{ ...deputy, role: 'teacher', isSchoolAdmin: false }, 'schoolAdminOnly'],
    [{ ...deputy, role: 'admin', schoolId: null, isSchoolAdmin: false }, 'schoolAdminOnly'],
    [{ ...deputy, role: 'student', isStaff: false, isSchoolAdmin: false }, 'wrongRole'],
  ] as const) {
    viewer = who as Partial<Viewer>
    for (const asked of ['reports', 'stats']) {
      expect(await open(asked, { reports: 1 })).toBeUndefined()
      expect(screen.getByTestId('no-access').textContent).toBe(reason)
    }
  }
  expect(people.getWaitingCounts).not.toHaveBeenCalled()
  expect(reports.countReported).not.toHaveBeenCalled()
})
