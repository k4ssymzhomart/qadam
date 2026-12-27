import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '@/lib/auth/routes'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// /me (P5 §6.2.11): the own portfolio, and the two sheets about committees that the server opens only from grade 9 on,
// whatever somebody writes into the address (P5-S17, P5-S19) [N9].
let viewer: Partial<Viewer>
let committeeVisible = true
vi.mock('next-intl/server', async () => {
  const { createTranslator } = await import('next-intl')
  return {
    getLocale: async () => 'ru',
    getTranslations: async (namespace: string) =>
      createTranslator({ locale: 'ru', messages: ru, namespace: namespace as 'profile' }),
  }
})
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/me',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded: async () => viewer }))
vi.mock('@/features/profile/queries', () => ({
  getMyProfile: async () => ({ school: 'Школа BINOM', staffTitle: null, subjects: [], skills: [], committeeVisible }),
}))
vi.mock('@/features/profile/hours-queries', () => ({
  getHoursSummary: async () => ({ schoolYear: 3, lifetime: 8.5, actions: 1, certificates: 2 }),
  getHoursHistory: async () => [],
}))
vi.mock('@/features/works/queries', () => ({ getMyWorks: async () => [], getWorkSteps: async () => ({ reviewed: 0 }) }))
// They read the database themselves; here it counts which of them the page asks for
vi.mock('@/features/profile/components/committee-sheets', () => ({
  CommitteePreview: ({ visible }: { visible: boolean }) => <p data-testid="preview">{String(visible)}</p>,
  ProfileViews: () => <p data-testid="views" />,
}))
vi.mock('@/features/profile/components/medals-section', () => ({
  MedalsSection: () => null,
  MedalsLoading: () => null,
}))
vi.mock('@/features/auth/components/sign-out-rows', () => ({ SignOutRow: () => null }))
vi.mock('@/features/profile/components/avatar-picker', () => ({ AvatarPicker: () => null }))
vi.mock('@/features/profile/components/skills-editor', () => ({ SkillsEditor: () => null }))
vi.mock('@/components/shell/app-header', () => ({ AppHeader: () => null }))
vi.mock('@/components/pwa/install-prompt', () => ({ InstallPrompt: () => null }))
const { default: MePage } = await import('@/app/(app)/me/(profile)/page')

const person = (role: Role, grade: number | null = null): Partial<Viewer> => ({
  id: 'me',
  role,
  grade,
  displayName: 'Аружан С.',
  avatarPreset: null,
  liveGrants: [],
  teacherStatus: 'none',
  institution: null,
  isSchoolAdmin: false,
  isStudentMember: role === 'student',
})
const show = async (sheet?: string) =>
  renderWithIntl(await MePage({ searchParams: Promise.resolve(sheet ? { sheet } : {}), params: Promise.resolve({}) }))
const has = (testId: string) => screen.queryByTestId(testId) !== null

beforeEach(() => {
  viewer = person('student', 10)
  committeeVisible = true
})

describe('the sheets about committees', () => {
  it.each([9, 11])('grade %s: both rows, and the sheet of the address', async (grade) => {
    viewer = person('student', grade)
    await show('committee-preview')
    expect([has('me-row-committee-preview'), has('me-row-profile-views')]).toEqual([true, true])
    expect(screen.getByTestId<HTMLDialogElement>('me-sheet').open).toBe(true)
    expect([has('preview'), has('views')]).toEqual([true, false])
  })

  it('nothing is read for a sheet that nobody has opened', async () => {
    await show()
    expect([has('preview'), has('views')]).toEqual([false, false])
    expect(screen.getByTestId<HTMLDialogElement>('me-sheet').open).toBe(false)
  })

  it.each([
    ['a student of grade 8', person('student', 8)],
    ['a student without a grade', person('student')],
    ['a teacher', person('teacher')],
    ['a committee', person('committee')],
    ['an administrator', person('admin')],
  ])('%s has neither row nor sheet, also with the address typed by hand', async (_, who) => {
    viewer = who
    for (const sheet of ['committee-preview', 'profile-views']) {
      const { unmount } = await show(sheet)
      for (const testId of ['me-row-committee-preview', 'me-row-profile-views', 'me-sheet', 'preview', 'views'])
        expect(has(testId), `${sheet}: ${testId}`).toBe(false)
      unmount()
    }
  })

  it.each(['settings', 'committee-preview ', '../admin'])('?sheet=%s opens nothing', async (sheet) => {
    await show(sheet)
    expect(screen.getByTestId<HTMLDialogElement>('me-sheet').open).toBe(false)
  })

  it.each([
    [true, true, 'true'],
    [false, true, 'false'], // the switch is off
    [true, false, 'false'], // the school has not confirmed them: a committee cannot open the page either
  ])('switch %s, confirmed %s: the preview says visible %s', async (on, confirmed, said) => {
    committeeVisible = on
    viewer = { ...person('student', 10), isStudentMember: confirmed }
    await show('committee-preview')
    expect(screen.getByTestId('preview').textContent).toBe(said)
  })
})

describe('«Скачать портфолио (PDF)»', () => {
  it('is there for every student, PDF first, from the address of the own portfolio', async () => {
    viewer = person('student', 6)
    const fetched = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 500 }))
    await show()
    fireEvent.click(screen.getByRole('button', { name: ru.home.downloadPortfolio }))
    expect(screen.getByTestId<HTMLInputElement>('export-format-pdf').checked).toBe(true)
    expect(has('export-format-xlsx')).toBe(true)
    expect(has('export-format-csv')).toBe(false)
    await act(async () => void fireEvent.click(screen.getByTestId('export-download')))
    expect(fetched.mock.calls[0]![0]).toBe('/api/export/portfolio?format=pdf')
    fetched.mockRestore()
  })

  it('is not there for whoever has no portfolio', async () => {
    viewer = person('teacher')
    await show()
    expect(has('me-download-portfolio')).toBe(false)
  })
})
