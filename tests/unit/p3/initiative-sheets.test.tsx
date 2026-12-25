import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { ScrollTo } from '@/components/shell/scroll-to'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { PendingProposal, TeacherInitiative } from '@/features/volunteer/queries'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { textOf } from './text-of'

type Answer = ActionResult<unknown>
const ok: Answer = { ok: true, data: undefined }
const actions = {
  decideProposal: vi.fn<(input: unknown) => Promise<Answer>>(),
  cancelInitiative: vi.fn<(input: unknown) => Promise<Answer>>(),
  grantInitiativeCoordinator: vi.fn<(input: unknown) => Promise<Answer>>(),
  revokeCoordinatorGrant: vi.fn<(input: unknown) => Promise<Answer>>(),
  deleteDraft: vi.fn<(input: unknown) => Promise<Answer>>(),
}
vi.mock('@/features/volunteer/actions', () => actions)

const { TeacherInitiativesLists } = await import('@/features/volunteer/components/teacher-initiatives')
const { ProposalActions } = await import('@/features/volunteer/components/proposal-sheets')
const { CancelInitiativeSheet } = await import('@/features/volunteer/components/cancel-sheet')
const { CoordinatorSheet } = await import('@/features/volunteer/components/coordinator-sheet')
const { DeleteDraftSheet } = await import('@/features/volunteer/components/delete-draft-sheet')

const t = ru.teacher.initiatives
const row = (over: Partial<TeacherInitiative> = {}): TeacherInitiative => ({
  id: 'i-1',
  href: '/teacher/initiatives/i-1',
  title: 'Уборка двора',
  category: 'ecology',
  status: 'published',
  dateLabel: 'сб, 19 дек., 10:00',
  registered: 28,
  capacity: 30,
  waiting: 0,
  ended: false,
  toConfirm: 0,
  ...over,
})
const proposal = (over: Partial<PendingProposal> = {}): PendingProposal => ({
  ...row({ status: 'pending_approval', registered: 0 }),
  location: 'Парк',
  format: 'offline',
  durationHours: 2.5,
  needsAdult: true,
  adultOnSite: false,
  ...over,
})
const show = (ui: React.ReactElement) =>
  renderWithIntl(
    <ToastProvider>
      {ui}
      <Toaster />
    </ToastProvider>,
  )
const press = async (id: string) => {
  fireEvent.click(screen.getByTestId(id))
  await act(async () => {})
}
const gone = (id: string) => waitFor(() => expect(screen.queryByTestId(id)).toBeNull())

beforeEach(() => {
  vi.clearAllMocks()
  for (const action of Object.values(actions)) action.mockResolvedValue(ok)
})

describe('«Одобрить»', () => {
  const approved = (grantFailed = false): Answer => ({ ok: true, data: { status: 'published', grantFailed } })

  it('sends the hours, the adult and the status of the organiser', async () => {
    actions.decideProposal.mockResolvedValue(approved())
    show(<ProposalActions proposal={proposal()} />)
    await press('proposal-approve')
    expect(screen.getByTestId<HTMLInputElement>('approve-hours').value).toBe('2.5')
    await press('approve-adult')
    await press('approve-grant-toggle')
    await press('approve-confirm')
    expect(actions.decideProposal).toHaveBeenCalledWith({
      initiativeId: 'i-1',
      decision: 'approve',
      hours: 2.5,
      adultOnSite: true,
      grantOrganizer: true,
    })
    await gone('approve-sheet')
    expect(screen.getByText(t.approved)).toBeTruthy()
    expect(screen.queryByText(t.grantFailed)).toBeNull()
  })

  it('asks for the adult only where one is needed, and says so at the tick', async () => {
    const { unmount } = show(<ProposalActions proposal={proposal({ needsAdult: false })} />)
    await press('proposal-approve')
    expect(screen.queryByTestId('approve-adult')).toBeNull()
    await press('approve-confirm')
    expect(actions.decideProposal.mock.lastCall![0]).not.toHaveProperty('adultOnSite')
    unmount()

    actions.decideProposal.mockResolvedValue({
      ok: false,
      error: { key: 'errors.adult_on_site_required', field: 'adultOnSite' },
    })
    show(<ProposalActions proposal={proposal()} />)
    await press('proposal-approve')
    await press('approve-confirm')
    expect(screen.getByTestId('approve-adult').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText(ru.errors.adult_on_site_required)).toBeTruthy()
    await press('approve-adult')
    expect(screen.queryByText(ru.errors.adult_on_site_required)).toBeNull()
  })

  it('says when the organiser did not become a coordinator', async () => {
    actions.decideProposal.mockResolvedValue(approved(true))
    show(<ProposalActions proposal={proposal({ needsAdult: false })} />)
    await press('proposal-approve')
    await press('approve-confirm')
    expect(screen.getByText(t.grantFailed)).toBeTruthy()
  })

  it('closes when another teacher was quicker', async () => {
    actions.decideProposal.mockResolvedValue({ ok: false, error: { key: 'teacher.initiatives.decided' } })
    show(<ProposalActions proposal={proposal()} />)
    await press('proposal-approve')
    await press('approve-confirm')
    await gone('approve-sheet')
    expect(screen.getByText(t.decided)).toBeTruthy()
  })
})

describe('«Вернуть с комментарием»', () => {
  it('sends the chips and the comment as one reason, and counts them together', async () => {
    show(<ProposalActions proposal={proposal()} />)
    await press('proposal-return')
    await press('return-reason-details')
    fireEvent.change(screen.getByTestId('return-comment'), { target: { value: 'Напиши адрес' } })
    expect(textOf(screen.getByTestId('return-sheet'))).toContain(`12 / ${300 - `${t.reasons.details}. `.length}`)
    await press('return-confirm')
    expect(actions.decideProposal).toHaveBeenCalledWith({
      initiativeId: 'i-1',
      decision: 'return',
      reason: 'Мало деталей. Напиши адрес',
    })
    await gone('return-sheet')
    expect(screen.getByText(t.returnedToast)).toBeTruthy()
  })

  it('asks for a reason at the comment', async () => {
    actions.decideProposal.mockResolvedValue({ ok: false, error: { key: 'errors.invalid_input', field: 'reason' } })
    show(<ProposalActions proposal={proposal()} />)
    await press('proposal-return')
    await press('return-confirm')
    const comment = screen.getByTestId('return-comment')
    expect(comment.getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(comment))
    await press('return-reason-lessons')
    expect(comment.getAttribute('aria-invalid')).not.toBe('true')
  })
})

describe('the lists of «События»', () => {
  const lists = (over: Partial<Parameters<typeof TeacherInitiativesLists>[0]>) =>
    show(<TeacherInitiativesLists mine={[]} pending={[]} past={[]} {...over} />)

  it('show the places, the status and what waits for a confirmation', () => {
    lists({
      mine: [
        row(),
        row({ id: 'i-2', ended: true, toConfirm: 3 }),
        row({ id: 'i-3', status: 'draft', registered: 0 }),
        row({ id: 'i-4', capacity: null }),
      ],
    })
    const [open, over, draft, free] = screen.getAllByTestId('teacher-initiative').map(textOf)
    expect(open).toContain('28 / 30')
    expect(open).toContain(ru.volunteer.initiativeStatus.published)
    expect(open).not.toContain(t.confirmList)
    expect(over).toContain(t.confirmList)
    expect(over).toContain(ru.volunteer.initiativeStatus.completed)
    expect(draft).toContain(ru.volunteer.initiativeStatus.draft)
    expect(draft).not.toContain('/')
    expect(free).toContain('Записались: 28')
    expect(screen.queryByTestId('teacher-initiatives-past')).toBeNull()
  })

  it('count the proposals and repeat what is over', () => {
    lists({ pending: [proposal()], past: [row({ id: 'i-9', status: 'cancelled' })] })
    expect(textOf(screen.getByTestId('teacher-initiatives-pending'))).toContain(`${t.sections.pending} · 1`)
    expect(textOf(screen.getByTestId('teacher-proposal'))).toContain('+2,5 ч')
    expect(screen.getByTestId('teacher-initiative-repeat').getAttribute('href')).toBe(
      '/teacher/initiatives/new?from=i-9',
    )
    expect(textOf(screen.getByTestId('teacher-initiative-past'))).toContain(ru.volunteer.initiativeStatus.cancelled)
    expect(screen.getByTestId('teacher-initiatives-mine').textContent).toContain(t.empty)
  })
})

describe('the sheets of one action', () => {
  it('cancel it only with a reason', async () => {
    actions.cancelInitiative.mockResolvedValueOnce({
      ok: false,
      error: { key: 'errors.invalid_input', field: 'reason' },
    })
    const onClose = vi.fn()
    show(<CancelInitiativeSheet open onClose={onClose} initiativeId="i-1" />)
    await press('cancel-sheet-confirm')
    expect(screen.getByTestId('cancel-sheet-reason').getAttribute('aria-invalid')).toBe('true')
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.change(screen.getByTestId('cancel-sheet-reason'), { target: { value: 'Дождь' } })
    await press('cancel-sheet-confirm')
    expect(actions.cancelInitiative).toHaveBeenLastCalledWith({ initiativeId: 'i-1', reason: 'Дождь' })
    expect(onClose).toHaveBeenCalled()
  })

  const coordinators = (grants = [{ id: 'g-1', userId: 's-1', name: 'Дана', untilLabel: '20 дек., 23:59' }]) =>
    show(
      <CoordinatorSheet
        open
        onClose={() => {}}
        initiativeId="i-1"
        endsAt="2026-12-19T08:00:00Z"
        untilLabel="20 декабря, 23:59"
        grants={grants as never}
        students={[
          { id: 's-1', name: 'Дана', meta: null },
          { id: 's-2', name: 'Тимур', meta: '9 класс' },
        ]}
      />,
    )

  it('give the status until the end of the next day, to somebody without it', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T08:00:00Z') })
    onTestFinished(() => void vi.useRealTimers())
    coordinators()
    expect(textOf(screen.getByTestId('coordinator-row'))).toContain('Дана')
    await press('coordinator-sheet-save') // nobody chosen
    expect(actions.grantInitiativeCoordinator).not.toHaveBeenCalled()
    await press('coordinator-student')
    expect(screen.queryByRole('radio', { name: /Дана/ })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /Тимур/ }))
    await act(async () => {})
    await press('coordinator-sheet-save')
    expect(actions.grantInitiativeCoordinator).toHaveBeenCalledWith({
      initiativeId: 'i-1',
      userId: 's-2',
      expiresAt: '2026-12-20T23:59',
    })
  })

  it('take the status back after a question', async () => {
    coordinators()
    await press('coordinator-revoke')
    expect(actions.revokeCoordinatorGrant).not.toHaveBeenCalled()
    await press('confirm-sheet-confirm')
    expect(actions.revokeCoordinatorGrant).toHaveBeenCalledWith({ grantId: 'g-1' })
  })

  it('delete a draft after a question', async () => {
    show(<DeleteDraftSheet open onClose={() => {}} initiativeId="i-1" audience="student" />)
    expect(actions.deleteDraft).not.toHaveBeenCalled()
    await press('confirm-sheet-confirm')
    expect(actions.deleteDraft).toHaveBeenCalledWith({ initiativeId: 'i-1' })
  })
})

it('scrolls to the section, also where the browser answers with a promise', () => {
  const scroll = vi.fn(async () => {})
  Element.prototype.scrollIntoView = scroll as never
  const { unmount } = render(
    <>
      <section id="pending" />
      <ScrollTo id="pending" />
    </>,
  )
  expect(scroll).toHaveBeenCalledOnce()
  expect(() => unmount()).not.toThrow()
})
