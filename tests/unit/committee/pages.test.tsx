import { act, fireEvent, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { getStudentPortfolio } from '@/features/committee/queries'
import type { Portfolio } from '@/features/committee/types'
import type { ActionResult } from '@/lib/errors'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// P5-S9, S10, S12, S21: what the routes of a committee show and, above all, how often they open a portfolio.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': 'test' }) }))
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => '/verify',
}))
const auth = { getViewer: vi.fn(), requireOnboarded: vi.fn() }
vi.mock('@/lib/auth/viewer', async (original) => ({ ...(await original<object>()), ...auth }))
const queries = { getStudentPortfolio: vi.fn(), searchStudents: vi.fn(), getShortlist: vi.fn() }
vi.mock('@/features/committee/queries', () => queries)
vi.mock('@/features/committee/actions', () => ({
  toggleShortlist: vi.fn(),
  saveShortlistNote: vi.fn(),
  countCommitteeResults: vi.fn(),
  loadMoreStudents: vi.fn(),
}))
const getActiveSchools = vi.fn()
vi.mock('@/features/onboarding/queries', () => ({ getActiveSchools }))
vi.mock('@/features/works/actions', () => ({ getWorkFileUrl: vi.fn() }))
const certificates = { goToCertificate: vi.fn(), verifyCode: vi.fn() }
vi.mock('@/features/certificates/actions', () => certificates)
const track = vi.fn<(name: string, props: unknown, context: unknown) => Promise<void>>(async () => {})
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent: vi.fn(async () => {}) }))
const downloadExport = vi.fn<(url: string, signal: AbortSignal) => Promise<ActionResult>>()
vi.mock('@/features/export/download', () => ({ downloadExport }))
// An async component below another one only renders on a server: it is read by itself in the first test of the closed seat
const seatScreen = await vi.importActual<typeof import('@/features/committee/components/seat-revoked')>(
  '@/features/committee/components/seat-revoked',
)
vi.mock('@/features/committee/components/seat-revoked', () => ({ SeatRevoked: () => <p data-testid="closed-seat" /> }))
// The shells read more of the session than these tests are about
const shell = (id: string) =>
  function Shell({ children }: { children: ReactNode }) {
    return <div data-testid={id}>{children}</div>
  }
vi.mock('@/components/shell/no-access-screen', () => ({
  ViewerShell: shell('committee-shell'),
  NoAccessScreen: () => <p data-testid="no-access-screen" />,
}))
vi.mock('@/components/shell/public-shell', () => ({ PublicShell: shell('public-shell') }))
vi.mock('@/features/analytics/components/activity-ping', () => ({ ActivityPing: () => null }))
vi.mock('@/features/auth/components/device-owner', () => ({ DeviceOwner: () => null }))

const search = await import('@/app/(app)/(committee)/committee/(search)/page')
const student = await import('@/app/(app)/(committee)/committee/students/[id]/page')
const shortlist = await import('@/app/(app)/(committee)/committee/shortlist/page')
const { default: CommitteeLayout } = await import('@/app/(app)/(committee)/committee/layout')
const verify = await import('@/app/(verify)/verify/page')
const { default: VerifyLayout } = await import('@/app/(verify)/layout')

const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const show = (ui: ReactElement) => renderWithIntl(<ToastProvider>{ui}</ToastProvider>)
const seat = { id: 'me', role: 'committee', isCommittee: true, deletionRequestedAt: null } as Viewer
const revoked = { ...seat, isCommittee: false } as Viewer
const pupil = { ...seat, role: 'student', isCommittee: false } as Viewer

const portfolio: Portfolio = {
  id: 's1',
  fullName: 'Серикова Аружан Маратовна',
  avatar: null,
  grade: '10 класс',
  school: 'BINOM School',
  bio: null,
  skills: [],
  interests: [],
  research: [],
  projects: [],
  certificates: [],
  hours: { total: 0, actions: 0, since: null, rows: [] },
}
const studentPage = () => student.default({ params: Promise.resolve({ id: 's1' }), searchParams: Promise.resolve({}) })
const inside = { children: <p data-testid="inside" />, params: Promise.resolve({}) }
const opens = (page: Awaited<ReturnType<typeof getStudentPortfolio>>) =>
  queries.getStudentPortfolio.mockResolvedValue(page)

beforeEach(() => {
  vi.clearAllMocks()
  auth.getViewer.mockResolvedValue(seat)
  auth.requireOnboarded.mockResolvedValue(seat)
  getActiveSchools.mockResolvedValue([])
  queries.searchStudents.mockResolvedValue({ items: [], offset: 0, next: null })
  queries.getShortlist.mockResolvedValue([])
})

describe('/committee/students/[id]', () => {
  it('opens the portfolio once, and the title of the tab names nobody', async () => {
    opens({ state: 'ok', portfolio, saved: true })
    const { title } = await student.generateMetadata()
    expect(queries.getStudentPortfolio).not.toHaveBeenCalled()
    show(await studentPage())
    expect(queries.getStudentPortfolio.mock.calls).toEqual([['s1', 'ru']])
    expect(textOf(by('portfolio-legal-name'))).toBe('Серикова Аружан Маратовна')
    expect(title).toContain(ru.export.pdf.title)
    expect(title).not.toMatch(/Серикова|Аружан|s1/)
  })

  it('tells the statistics that somebody was opened, not who', async () => {
    opens({ state: 'ok', portfolio, saved: false })
    await studentPage()
    expect(track.mock.calls.map(([name, props]) => [name, props])).toEqual([
      ['portfolio_viewed', { viewer: 'committee' }],
    ])
  })

  it('«Проверить грамоту» asks about that code, and the student is not opened once more for it', async () => {
    const issued = { kind: 'award', issuedOn: '18 декабря 2026 г.', hours: null } as const
    const two = [
      { ...issued, code: 'QDM-7F3K-9X2M', title: 'Качество воды' },
      { ...issued, code: 'QDM-1111-2222', title: 'Субботник' },
    ]
    opens({ state: 'ok', portfolio: { ...portfolio, certificates: two }, saved: false })
    certificates.verifyCode.mockResolvedValue({ ok: true, data: { status: 'error' } })
    show(await studentPage())
    expect(certificates.verifyCode).not.toHaveBeenCalled() // every check is counted: only a tap makes one
    await act(async () => void fireEvent.click(screen.getAllByTestId('committee-verify')[1]!))
    expect(certificates.verifyCode.mock.calls).toEqual([[{ code: 'QDM-1111-2222' }]])
    expect(maybe('verify-result')).not.toBeNull()
    expect([queries.getStudentPortfolio, router.refresh].map((one) => one.mock.calls.length)).toEqual([1, 0])
  })

  it.each([
    ['hidden', 'portfolio-hidden', ru.committee.hidden],
    ['limited', 'portfolio-limited', ru.committee.limitedTitle],
  ] as const)(
    '%s: a screen with the way back to the search, and nothing is counted as a view',
    async (state, id, words) => {
      opens({ state })
      show(await studentPage())
      expect(textOf(by(id))).toContain(words)
      expect(screen.getByRole('link', { name: ru.committee.backToSearch }).getAttribute('href')).toBe('/committee')
      expect(track).not.toHaveBeenCalled()
    },
  )

  it('a seat that was closed opens nobody', async () => {
    auth.requireOnboarded.mockResolvedValue(revoked)
    show(await studentPage())
    expect(maybe('closed-seat')).not.toBeNull()
    expect(queries.getStudentPortfolio).not.toHaveBeenCalled()
  })

  it('«Скачать PDF» says that it works, waits for the file and offers another try after a refusal', async () => {
    opens({ state: 'ok', portfolio, saved: false })
    show(await studentPage())
    let answer: (result: ActionResult) => void = () => {}
    downloadExport.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const button = by('portfolio-download-pdf')
    expect([button.textContent, button.dataset.variant]).toEqual([ru.committee.downloadPdf, 'ink'])
    await act(async () => void fireEvent.click(button))
    await act(async () => void fireEvent.click(button))
    expect(downloadExport.mock.calls.map(([url]) => url)).toEqual(['/api/export/students/s1?format=pdf'])
    expect([button.textContent, button.getAttribute('aria-disabled')]).toEqual([ru.export.preparing, 'true'])
    await act(async () => answer({ ok: false, error: { key: 'errors.pdf_unavailable' } }))
    expect(button.textContent).toBe(ru.committee.downloadPdf)
    expect(textOf(by('export-error'))).toContain(ru.errors.pdf_unavailable)
    downloadExport.mockResolvedValue({ ok: true, data: undefined })
    by('export-retry').focus()
    await act(async () => void fireEvent.click(by('export-retry')))
    expect(downloadExport).toHaveBeenCalledTimes(2)
    expect(maybe('export-error')).toBeNull()
    expect(document.activeElement).toBe(button)
  })
})

describe('a closed seat', () => {
  it('is told in words, with a way out that does not lead back here', async () => {
    show(await seatScreen.SeatRevoked())
    expect(textOf(by('committee-seat-revoked'))).toContain(ru.committee.seatRevokedTitle)
    expect(screen.getByRole('link', { name: ru.common.home }).getAttribute('href')).toBe('/explore')
  })

  it('asks the database for nobody on the other pages', async () => {
    auth.requireOnboarded.mockResolvedValue(revoked)
    const { unmount } = show(await search.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }))
    expect(maybe('closed-seat')).not.toBeNull()
    unmount()
    show(await shortlist.default())
    expect(maybe('closed-seat')).not.toBeNull()
    expect([queries.searchStudents, queries.getShortlist].map((one) => one.mock.calls.length)).toEqual([0, 0])
  })

  it('keeps the tabs; every other role is turned away before them', async () => {
    auth.requireOnboarded.mockResolvedValue(revoked)
    const { unmount } = show(await CommitteeLayout(inside))
    expect([maybe('committee-shell'), maybe('closed-seat'), maybe('inside')].map(Boolean)).toEqual([true, true, false])
    unmount()
    auth.requireOnboarded.mockResolvedValue(pupil)
    show(await CommitteeLayout(inside))
    expect([maybe('no-access-screen'), maybe('inside')].map(Boolean)).toEqual([true, false])
  })
})

describe('/committee', () => {
  it('a page behind the last student leads to the first one', async () => {
    const old = search.default({
      params: Promise.resolve({}),
      searchParams: Promise.resolve({ dir: 'ecology', page: '9' }),
    })
    await expect(old).rejects.toMatchObject({ digest: expect.stringContaining('/committee?dir=ecology') })
  })

  it('has titles without a word of the search', async () => {
    const titles = await Promise.all([
      search.generateMetadata(),
      shortlist.generateMetadata(),
      verify.generateMetadata(),
    ])
    expect(titles.map(({ title }) => String(title).split(' · ')[0])).toEqual([
      ru.committee.title,
      ru.nav.shortlist,
      ru.verify.title,
    ])
  })
})

describe('/verify', () => {
  const page = (query: Record<string, string | string[]> = {}) =>
    verify.default({ params: Promise.resolve({}), searchParams: Promise.resolve(query) })
  const whole = async () => show(await VerifyLayout({ children: await page(), params: Promise.resolve({}) }))
  const shells = () => [maybe('committee-shell'), maybe('public-shell')].map(Boolean)

  it('keeps the tabs of a committee', async () => {
    await whole()
    expect(shells()).toEqual([true, false])
    expect(screen.getAllByRole('heading', { level: 1 }).map(textOf)).toEqual([ru.verify.title])
    expect(maybe('verify-code-input')).not.toBeNull()
  })

  it.each([
    ['a guest', null],
    ['a student', pupil],
    ['a member whose access was closed', revoked],
    ['a member who is leaving', { ...seat, deletionRequestedAt: '2026-12-27T00:00:00Z' } as Viewer],
  ])('is the public page for %s', async (_who, viewer) => {
    auth.getViewer.mockResolvedValue(viewer)
    await whole()
    expect(shells()).toEqual([false, true])
    expect(screen.getAllByRole('heading', { level: 1 }).map(textOf)).toEqual([ru.verify.title])
  })

  it('stands also when the profile cannot be read', async () => {
    auth.getViewer.mockRejectedValue(new Error('no database'))
    await whole()
    expect(shells()).toEqual([false, true])
  })
})
