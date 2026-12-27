import { screen, within } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScanTarget } from '@/features/attendance/types'
import type { ScanCampaign } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// Which of its faces /scan shows (prompt P6 §6, P6-S12). Who may scan what is up to the queries and to the database.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/i18n/more-texts', () => ({ MoreTexts: ({ children }: { children: ReactNode }) => children }))
let viewer: object
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded: async () => viewer }))
const queries = vi.hoisted(() => ({ campaigns: vi.fn(), targets: vi.fn(), board: vi.fn() }))
vi.mock('@/features/launch/queries', () => ({ getScanCampaigns: queries.campaigns }))
vi.mock('@/features/profile/hours-queries', () => ({ getLiveScanTargets: queries.targets }))
vi.mock('@/features/attendance/queries', () => ({ getAttendanceBoard: queries.board }))
vi.mock('@/features/volunteer/queries', () => ({ getSchoolStudents: async () => [] }))
vi.mock('@/features/attendance/components/attendance-board', () => ({
  AttendanceBoard: () => <p data-testid="attendance-board" />,
}))
vi.mock('@/lib/qr', () => ({ renderQrSvg: async (text: string) => `<svg data-text="${text}"></svg>` }))
vi.mock('@/lib/site-url', () => ({ getSiteUrl: () => 'https://qadam.example' }))
vi.mock('@/features/launch/components/coupon-scanner', () => ({
  CouponScanner: ({ campaign, homeHref, elsewhere }: Record<string, never> & { campaign: ScanCampaign }) => (
    <section data-testid="scanner" data-slug={campaign.slug} data-home={homeHref}>
      {elsewhere}
    </section>
  ),
}))

const { default: ScanPage, generateViewport } = await import('@/app/(app)/scan/page')

type Search = Record<string, string>
const props = (search: Search) => ({ params: Promise.resolve({}), searchParams: Promise.resolve(search) })
const open = async (search: Search = {}) => renderWithIntl((await ScanPage(props(search))) as ReactElement)

const campaign = (slug: string): ScanCampaign => ({
  id: slug,
  slug,
  title: `Буфет ${slug}`,
  prize: 'x',
  isTest: false,
  startsAt: null,
  endsAt: null,
})
const target = (id: string): ScanTarget => ({ id, title: `Акция ${id}`, timeLabel: '10:00–12:00', location: null })
const student = {
  id: 'me',
  role: 'student',
  onboarded: true,
  isAdmin: false,
  isStaff: false,
  liveGrants: [] as object[],
}
const given = (campaigns: ScanCampaign[], targets: ScanTarget[] = [], over: object = {}) => {
  queries.campaigns.mockResolvedValue(campaigns)
  queries.targets.mockResolvedValue(targets)
  viewer = { ...student, ...over }
}
beforeEach(() => {
  vi.clearAllMocks()
  // a phone: `(pointer: fine)` is false
})

describe('the buffet', () => {
  it('one campaign opens its scanner', async () => {
    given([campaign('binom')])
    await open()
    expect(screen.getByTestId('scanner').dataset).toMatchObject({ slug: 'binom', home: '/home' })
    expect(screen.queryByTestId('scan-attendance')).toBeNull()
  })

  it.each<[Search, string | null]>([
    [{}, null],
    [{ c: 'fair' }, 'fair'],
    [{ c: 'somebody-elses' }, null],
  ])('of several %o opens %s', async (search, slug) => {
    given([campaign('binom'), campaign('fair')])
    await open(search)
    if (slug) expect(screen.getByTestId('scanner').dataset.slug).toBe(slug)
    else
      expect(
        within(screen.getByTestId('scan-picker'))
          .getAllByRole('link')
          .map((link) => link.getAttribute('href')),
      ).toEqual(['/scan?c=binom', '/scan?c=fair'])
  })

  it('and an action today is a link away, not in the way', async () => {
    given([campaign('binom')], [target('1')])
    await open()
    expect(within(screen.getByTestId('scanner')).getByTestId('scan-attendance').getAttribute('href')).toBe(
      '/scan?initiative=1',
    )
  })

  it('the admin goes back to the admin pages', async () => {
    given([campaign('binom')], [], { role: 'admin', isAdmin: true })
    await open()
    expect(screen.getByTestId('scanner').dataset.home).toBe('/admin')
  })

  it('at a desk: the phone is the scanner, and its code is on the screen', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query.includes('fine'),
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    )
    given([campaign('binom')], [target('1')])
    const { container } = await open()
    expect(screen.queryByTestId('scanner')).toBeNull()
    expect(textOf(screen.getByTestId('scan-desktop'))).toContain('Сканер работает на телефоне')
    expect(container.querySelector('[data-text]')!.getAttribute('data-text')).toBe('https://qadam.example/scan')
    expect(screen.getByTestId('scan-attendance')).toBeTruthy()
    vi.restoreAllMocks()
  })
})

describe('the marking of participants stays as phase 3 made it', () => {
  it('without a campaign one action is opened, several are offered', async () => {
    given([], [target('1')])
    await expect(open()).rejects.toThrow('REDIRECT /scan?initiative=1')
    given([], [target('1'), target('2')])
    await open()
    expect(within(screen.getByTestId('scan-target-picker')).getAllByRole('link')).toHaveLength(2)
  })

  it('`?initiative=` is about that action, also for who scans coupons', async () => {
    given([campaign('binom')])
    queries.board.mockResolvedValue({ mode: 'coordinator', status: 'published', initiativeId: '1', grants: [] })
    await open({ initiative: '30000000-0000-4000-a000-000000000001' })
    expect(screen.getByTestId('attendance-board')).toBeTruthy()
    expect(queries.campaigns).not.toHaveBeenCalled()
  })
})

describe('without any right today', () => {
  it.each([
    ['a student', {}, '/home', 'Попроси организатора акции'],
    ['a teacher', { role: 'teacher', isStaff: true }, '/teacher', 'Попроси организатора акции'],
    [
      'a coordinator of the school on a day without an action',
      { liveGrants: [{ scope: 'school', id: 's', expiresAt: null }] },
      '/home',
      ru.scan.nothingToday,
    ],
  ])('%s sees the lock before any camera', async (_, over, home, words) => {
    given([], [], over)
    await open()
    const lock = screen.getByTestId('scan-no-grant')
    expect(textOf(lock)).toContain('Сканер только для координаторов')
    expect(textOf(lock)).toContain(words)
    expect(within(lock).getByRole('link', { name: 'На главную' }).getAttribute('href')).toBe(home)
    // somebody who has just asked for the right looks again from here
    expect(screen.queryByTestId('coupon-reload') !== null).toBe(!('liveGrants' in over))
  })
})

it('the bar of the phone is dark over the scanner and white over a list', async () => {
  expect(await generateViewport(props({}))).toEqual({ themeColor: '#0B0B0F' })
  expect(await generateViewport(props({ c: 'binom' }))).toEqual({ themeColor: '#0B0B0F' })
  expect(await generateViewport(props({ initiative: '1' }))).toEqual({})
})
