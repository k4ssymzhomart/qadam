import { fireEvent, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// Proposing an action needs a confirmed school; /projects/new shows the same screen (tests/unit/works/builder-pages.test.tsx).
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}))
let viewer = { id: 'me', role: 'student', isStudentMember: false, membershipDeclined: false }
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded: async () => viewer }))
const Form = () => null
vi.mock('@/features/volunteer/components/initiative-form-screen', () => ({ InitiativeFormScreen: Form }))
vi.mock('@/features/onboarding/components/confirm-school', () => ({
  ConfirmSchoolSheet: ({ open, onClose }: { open: boolean; onClose: () => void }) => (
    <dialog open={open} data-testid="confirm-school">
      <button onClick={onClose} data-testid="close" />
    </dialog>
  ),
}))

const { default: NewProposalPage } = await import('@/app/(app)/(student)/volunteer/new/page')
const open = () =>
  NewProposalPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }) as Promise<ReactElement>
const sheet = () => screen.getByTestId('confirm-school') as HTMLDialogElement

describe('/volunteer/new for a student the school has not confirmed', () => {
  it('opens the sheet for the code, and again after it was closed', async () => {
    renderWithIntl(await open())
    const page = screen.getByTestId('proposal-needs-school')
    expect(textOf(page)).toContain(ru.home.title.confirmSchool)
    expect(textOf(page)).toContain(ru.home.verifyBody)
    expect(sheet().open).toBe(true)
    fireEvent.click(screen.getByTestId('close'))
    expect(sheet().open).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: ru.home.enterCode }))
    expect(sheet().open).toBe(true)
  })

  it('says that the school did not find them', async () => {
    viewer = { ...viewer, membershipDeclined: true }
    renderWithIntl(await open())
    expect(textOf(screen.getByTestId('proposal-needs-school'))).toContain(ru.home.declinedTitle + ru.home.declinedBody)
  })

  it('is the form for everybody else', async () => {
    viewer = { ...viewer, isStudentMember: true, membershipDeclined: false }
    expect((await open()).type).toBe(Form)
  })
})
