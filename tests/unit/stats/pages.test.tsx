import { render, screen, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { SchoolStats } from '@/features/stats/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl } from '../render'
import { refused, restDb } from '../reviews/rest-db'

// Where the numbers stand outside of a school's own hub: the tiles of /admin and the strip of the portal (P5-S15, P5-S18)
// [F5.3]. `stats()` decides who gets which numbers (pgTAP); the database here says what the test wants.
const db = restDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
const redirect = vi.fn((to: string) => {
  throw new Error(`REDIRECT ${to}`)
})
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  redirect,
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
}))
let viewer: object | null
vi.mock('@/lib/auth/viewer', () => ({ getViewer: async () => viewer, requireOnboarded: async () => viewer }))
vi.mock('@/components/shell/no-access-screen', () => ({ NoAccess: () => <p data-testid="no-access" /> }))
vi.mock('@/components/shell/public-shell', () => ({
  PublicShell: ({ children }: { children: ReactElement }) => children,
}))
vi.mock('@/components/shell/language-switcher', () => ({ LanguageSwitcher: () => null }))
vi.mock('@/features/auth/components/portal-auth', () => ({ PortalAuth: () => <p data-testid="portal-auth" /> }))
vi.mock('@/features/analytics/components/portal-viewed', () => ({ PortalViewed: () => null }))
vi.mock('@/features/admin/actions', () => ({ confirmUserEmail: vi.fn(), setUserRole: vi.fn() }))
// Asks the database and Telegram, and an async part inside <Suspense> does not render in jsdom: tests/unit/admin/health-card.test.tsx
vi.mock('@/components/admin/health-card', () => ({ HealthCard: () => null, HealthCardLoading: () => null }))
vi.mock('@/features/admin/queries', () => ({
  getAdminTeacherQueues: async () => ({ pending: [], deputies: [] }),
  getSchoolCount: async () => 3,
  getUnconfirmedEmails: async () => [],
}))
const { default: Portal } = await import('@/app/(public)/page')
const { default: AdminPage } = await import('@/app/(app)/(admin)/admin/page')
const PortalPage = (query: Record<string, string> = {}) =>
  Portal({ params: Promise.resolve({}), searchParams: Promise.resolve(query) })

const totals: SchoolStats['totals'] = {
  students: 1240,
  teachers: 41,
  participants: 312,
  volunteer_hours: 1240.5,
  initiatives: 34,
  projects: 61,
  research: 25,
  certificates: 402,
  hackathons: 3,
}
const open = async (page: () => Promise<ReactElement>) => render(inIntl(<ToastProvider>{await page()}</ToastProvider>))

beforeEach(() => {
  viewer = null
  db.calls.length = 0
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('the strip on the portal', () => {
  const strip = () => screen.queryByTestId('portal-counters')

  it('stands in the violet panel, which a phone never shows, when all three numbers have ten', async () => {
    db.answers({ 'rpc/stats': { rows: totals } })
    await open(() => PortalPage())
    expect(textOf(strip())).toBe('1 240 часов · 86 работ · 34 акции')
    const panel = strip()!.closest('[data-surface="violet"]')!
    expect(panel.className).toMatch(/(^| )hidden( |$)/)
    expect(panel.className).toContain('lg:flex')
    // The numbers of all schools together, asked without a school
    expect(db.to('rpc/stats').map(({ body }) => body)).toEqual([{}])
  })

  it.each([
    ['nine hours', { volunteer_hours: 9.5 }],
    ['nine works of both kinds', { projects: 5, research: 4 }],
    ['nine actions', { initiatives: 9 }],
  ])('%s are too few: no strip, and no words about it', async (_name, change) => {
    db.answers({ 'rpc/stats': { rows: { ...totals, ...change } } })
    await open(() => PortalPage())
    expect(strip()).toBeNull()
    expect(screen.getByTestId('portal-auth')).not.toBeNull()
  })

  it('ten of each are enough', async () => {
    db.answers({
      'rpc/stats': { rows: { ...totals, volunteer_hours: 10, projects: 4, research: 6, initiatives: 10 } },
    })
    await open(() => PortalPage())
    expect(textOf(strip())).toBe('10 часов · 10 работ · 10 акций')
  })

  it('without the numbers people still sign in', async () => {
    db.answers({ 'rpc/stats': refused('boom', 'XX000') })
    await open(() => PortalPage())
    expect(strip()).toBeNull()
    expect(screen.getByTestId('portal-auth')).not.toBeNull()
  })

  it('somebody who is signed in goes on to their home, and nothing is counted for them', async () => {
    viewer = { id: 'me', role: 'student', onboarded: true }
    await expect(PortalPage()).rejects.toThrow('REDIRECT')
    expect(db.calls).toEqual([])
  })

  it('a sign-in that Google finished too late ends here: on to the callback, which knows where it began', async () => {
    const late = { error: 'invalid_request', error_code: 'bad_oauth_state', error_description: 'expired' }
    await expect(PortalPage(late)).rejects.toThrow('REDIRECT /auth/callback?error=expired')
    viewer = { id: 'me', role: 'student', onboarded: true }
    await expect(PortalPage(late)).rejects.toThrow('REDIRECT /home')
  })
})

describe('/admin', () => {
  const people: Record<string, number> = { student: 1240, teacher: 41, school_admin: 2, committee: 3, admin: 1 }
  const schools = [
    { id: 'binom', name_ru: 'Школа BINOM', name_kk: 'BINOM мектебі', name_en: null },
    { id: 'other', name_ru: 'Другая школа', name_kk: 'Басқа мектеп', name_en: null },
  ]
  beforeEach(() => {
    viewer = { id: 'admin', role: 'admin', isAdmin: true }
    db.answers({
      profiles: ({ query }) => ({ count: people[query.role!.replace('eq.', '')] }),
      schools: { rows: schools },
      'rpc/stats': ({ body }) => ({
        rows: { ...totals, pending_reviews: (body as { p_school_id: string }).p_school_id === 'binom' ? 4 : 0 },
      }),
    })
  })

  it('has one block with the users by role and one with every active school', async () => {
    await open(AdminPage)
    expect([...screen.getByTestId('admin-users-by-role').children].map(textOf)).toEqual([
      'Ученики1 240',
      'Учителя41',
      'Завучи2',
      'Комиссия3',
      'Администраторы1',
    ])
    expect(screen.getAllByRole('heading', { name: ru.stats.usersByRole })).toHaveLength(1)
    expect(textOf(screen.getByTestId('admin-to-schools'))).toContain('3')
    const [binom, other] = within(screen.getByTestId('admin-stats')).getAllByTestId('admin-stats-school')
    expect(textOf(binom)).toContain('Школа BINOM')
    expect(textOf(binom)).toContain('Ждут проверки · 4')
    expect(textOf(other)).toContain('Ждут проверки · 0')
    expect(db.to('schools')[0]!.query).toMatchObject({ is_active: 'eq.true' })
    expect(db.to('rpc/stats').map(({ body }) => body)).toEqual([{ p_school_id: 'binom' }, { p_school_id: 'other' }])
  })

  it('without an active school there is no empty block', async () => {
    db.answers({ profiles: { count: 1 } })
    await open(AdminPage)
    expect(screen.queryByTestId('admin-stats')).toBeNull()
  })

  it('counts nothing for anybody else', async () => {
    viewer = { id: 'me', role: 'school_admin', isAdmin: false }
    await open(AdminPage)
    expect(screen.getByTestId('no-access')).not.toBeNull()
    expect(db.calls).toEqual([])
  })
})
