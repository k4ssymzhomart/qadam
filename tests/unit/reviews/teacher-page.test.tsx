import { screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// /teacher and its layout for each kind of teacher (P5-S1, P2-S9): the inbox is for the confirmed ones only.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/teacher',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}))
let viewer: Viewer
vi.mock('@/lib/auth/viewer', () => ({
  requireOnboarded: async () => viewer,
  hasRole: ({ role }: Viewer, ...roles: string[]) => roles.includes(role ?? ''),
}))
const getTeacherInbox = vi.fn()
const getInboxDot = vi.fn<(viewer: Viewer) => Promise<boolean>>()
vi.mock('@/features/reviews/queries', () => ({ getTeacherInbox, getInboxDot }))
vi.mock('@/features/reviews/decide-student', () => ({}))
const getWaitingCounts = vi.fn()
vi.mock('@/features/admin/queries', () => ({ getWaitingCounts }))
vi.mock('@/features/certificates/awards', () => ({ getMyAwards: async () => [] }))
vi.mock('@/features/onboarding/queries', () => ({ getActiveSchools: async () => [] }))
vi.mock('@/features/onboarding/components/reapply-form', () => ({ ReapplyForm: () => <p data-testid="reapply" /> }))
/** The words of the school in the last notification */
let reason: string | null
const reads: string[] = []
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const query: Record<string, unknown> = {}
    for (const step of ['select', 'eq', 'order', 'limit']) query[step] = () => query
    query.maybeSingle = async () => ({ data: { payload: { reason } }, error: null })
    return { from: (table: string) => (reads.push(table), query) }
  },
}))
const shell = vi.fn<(props: { badges?: string[] }) => void>()
vi.mock('@/components/shell/no-access-screen', () => ({
  ViewerShell: ({ children, ...props }: { children: React.ReactNode; badges?: string[] }) => {
    shell(props)
    return children
  },
  NoAccessScreen: ({ reason }: { reason: string }) => <p data-testid="no-access">{reason}</p>,
}))
const { default: TeacherPage } = await import('@/app/(app)/(teacher)/teacher/(inbox)/page')
const { default: TeacherLayout } = await import('@/app/(app)/(teacher)/teacher/layout')

const who = (change: Partial<Viewer> = {}) =>
  ({
    id: 'me',
    role: 'teacher',
    schoolId: 'binom',
    teacherStatus: 'verified',
    isStaff: true,
    isSchoolAdmin: false,
    ...change,
  }) as Viewer
/** Page and layout are async, and so is the component each of them answers with: resolved as the server does it */
async function resolved(answer: Promise<ReactElement>) {
  const node = await answer
  return typeof node.type === 'function' && node.type.constructor.name === 'AsyncFunction'
    ? await (node.type as (props: unknown) => Promise<ReactElement>)(node.props)
    : node
}
const show = async () => renderWithIntl(<ToastProvider>{await resolved(TeacherPage())}</ToastProvider>)
const layout = async () =>
  renderWithIntl(await resolved(TeacherLayout({ children: <p data-testid="child" />, params: Promise.resolve({}) })))

beforeEach(() => {
  vi.clearAllMocks()
  viewer = who()
  reason = null
  reads.length = 0
  getInboxDot.mockResolvedValue(false)
  getWaitingCounts.mockResolvedValue({ students: 0, consent: 0, teachers: 0 })
  getTeacherInbox.mockResolvedValue({
    sections: [],
    primary: { kind: 'create', href: '/teacher/initiatives/new' },
    students: [],
    stats: null,
    firstRun: true,
  })
})

describe('/teacher', () => {
  it('a confirmed teacher gets the inbox; the consents of the school are not theirs to know', async () => {
    await show()
    expect(screen.getByTestId('teacher-inbox')).not.toBeNull()
    expect(screen.getByTestId('teacher-first-run')).not.toBeNull()
    expect(getTeacherInbox).toHaveBeenCalledExactlyOnceWith(viewer, 'ru')
    expect(getWaitingCounts).not.toHaveBeenCalled()
  })

  it('the deputy head also sees that a consent is waited for', async () => {
    viewer = who({ role: 'school_admin', isSchoolAdmin: true })
    getWaitingCounts.mockResolvedValue({ students: 3, consent: 2, teachers: 1 })
    await show()
    expect(getWaitingCounts).toHaveBeenCalledExactlyOnceWith('binom')
    expect(textOf(screen.getByTestId('inbox-consent'))).toBe(`${ru.teacher.school.askingConsent} · 2`)
  })

  it.each([
    ['pending', 'teacher-pending', ru.teacher.pendingTitle],
    ['rejected', 'teacher-rejected', ru.teacher.rejectedNoReason],
    ['revoked', 'teacher-revoked', ru.teacher.revokedNoReason],
  ] as const)('%s: the status of phase 2, and nothing is asked for an inbox', async (teacherStatus, testId, words) => {
    viewer = who({ teacherStatus, isStaff: false })
    await show()
    expect(textOf(screen.getByTestId(testId))).toContain(words)
    expect(screen.queryByTestId('teacher-inbox')).toBeNull()
    expect(screen.queryAllByTestId('reapply')).toHaveLength(teacherStatus === 'rejected' ? 1 : 0)
    expect(getTeacherInbox).not.toHaveBeenCalled()
    expect(getWaitingCounts).not.toHaveBeenCalled()
    // only the reason of the decision
    expect(reads).toEqual(teacherStatus === 'pending' ? [] : ['notifications'])
  })

  it('a decision with a reason says the reason', async () => {
    viewer = who({ teacherStatus: 'rejected', isStaff: false })
    reason = 'Не нашли вас в списке сотрудников'
    await show()
    expect(textOf(screen.getByTestId('teacher-rejected'))).toContain(reason)
  })
})

describe('the dot on «Входящие»', () => {
  it('stands on every page of the cabinet while something waits', async () => {
    getInboxDot.mockResolvedValue(true)
    await layout()
    expect(screen.getByTestId('child')).not.toBeNull()
    expect(shell.mock.calls.at(-1)![0].badges).toEqual(['inbox'])
  })
  it('nothing waits: no dot', async () => {
    await layout()
    expect(shell.mock.calls.at(-1)![0].badges).toBeUndefined()
  })
  it('is not asked for people of another role', async () => {
    viewer = who({ role: 'student', isStaff: false })
    await layout()
    expect(textOf(screen.getByTestId('no-access'))).toBe('wrongRole')
    expect(getInboxDot).not.toHaveBeenCalled()
  })
})
