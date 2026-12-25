import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ActionResult } from '@/lib/errors'
import type { JoinResult } from '@/features/volunteer/types'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { textOf } from './text-of'

const actions = {
  joinInitiative: vi.fn<(input: unknown) => Promise<ActionResult<JoinResult>>>(),
  leaveInitiative: vi.fn<(input: unknown) => Promise<ActionResult<{ promoted: number }>>>(),
}
vi.mock('@/features/volunteer/actions', () => actions)
vi.mock('@/features/onboarding/actions', () => ({ submitSchoolJoinCode: vi.fn() }))

const { JoinButton } = await import('@/features/volunteer/components/join-button')
const { FIRST_JOIN_KEY, FirstJoinCelebration } = await import('@/features/volunteer/components/first-join')

const t = ru.volunteer
type Props = ComponentProps<typeof JoinButton>
const target: Props['initiative'] = {
  id: 'i-1',
  title: 'Субботник',
  capacity: 30,
  taken: 12,
  waitlistEnabled: true,
  isToday: false,
  gradeMin: null,
  gradeMax: null,
}
const page = (props: Partial<Props> = {}) => (
  <ToastProvider>
    <h1>Акции</h1>
    <JoinButton initiative={target} viewer="none" entry="feed" {...props} />
    <Toaster />
  </ToastProvider>
)
const show = (props: Partial<Props> = {}) => renderWithIntl(page(props))
const pill = () => screen.queryByTestId('volunteer-status-pill')
const joinButton = () => screen.queryByTestId('volunteer-join-button')
const status = () => screen.getByRole('status')
const answer = (status: JoinResult['status'], position: number | null = null) =>
  ({ ok: true, data: { status, position } }) as const

function later<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}
const tap = (element: HTMLElement | null) => {
  element!.focus()
  fireEvent.click(element!)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  localStorage.clear()
  localStorage.setItem(FIRST_JOIN_KEY, '1')
  actions.leaveInitiative.mockResolvedValue({ ok: true, data: { promoted: 0 } })
})

describe('JoinButton (F2.2)', () => {
  it('sends the action and where the tap came from', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    show({ entry: 'home' })
    tap(joinButton())
    await waitFor(() => expect(textOf(pill())).toContain(t.status.registered))
    expect(actions.joinInitiative).toHaveBeenCalledExactlyOnceWith({ initiativeId: 'i-1', entry: 'home' })
  })

  it('shows the pill within 300 ms, before the server has answered, and moves the focus to it', async () => {
    const server = later<ActionResult<JoinResult>>()
    actions.joinInitiative.mockReturnValue(server.promise)
    vi.useFakeTimers()
    show()
    tap(joinButton())
    expect(joinButton()?.getAttribute('aria-busy')).toBe('true')
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(textOf(pill())).toContain(t.status.registered)
    expect(joinButton()).toBeNull()
    expect(document.activeElement).toBe(pill())
    expect(textOf(status())).toBe('') // nothing is promised before the answer
    await act(async () => server.resolve(answer('registered')))
    expect(textOf(status())).toContain(t.joinedToast)
    expect(document.activeElement).toBe(pill())
  })

  it('ignores a second tap while the first is on its way', async () => {
    const server = later<ActionResult<JoinResult>>()
    actions.joinInitiative.mockReturnValue(server.promise)
    show()
    tap(joinButton())
    fireEvent.click(joinButton()!)
    await act(async () => server.resolve(answer('registered')))
    expect(actions.joinInitiative).toHaveBeenCalledTimes(1)
  })

  it('the second tap of a double tap does not open the card, a later one does', async () => {
    vi.useFakeTimers()
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    renderWithIntl(
      <article>
        <a href="#card">Субботник</a>
        {page()}
      </article>,
    )
    tap(joinButton())
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(fireEvent.click(screen.getByRole('link'))).toBe(false)
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(fireEvent.click(screen.getByRole('link'))).toBe(true)
  })

  it('«Ты в списке» goes when the registration was cancelled elsewhere on the page', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    const { rerender } = show()
    tap(joinButton())
    expect(await screen.findByText(t.joinedToast)).not.toBeNull()
    rerender(inIntl(page({ viewer: 'registered' })))
    expect(screen.getByText(t.joinedToast)).not.toBeNull()
    rerender(inIntl(page({ viewer: 'none' })))
    expect(screen.queryByText(t.joinedToast)).toBeNull()
  })

  it('goes back to the button with the error in words when the server refuses', async () => {
    const server = later<ActionResult<JoinResult>>()
    actions.joinInitiative.mockReturnValue(server.promise)
    vi.useFakeTimers()
    show()
    tap(joinButton())
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(pill()).not.toBeNull()
    await act(async () => server.resolve({ ok: false, error: { key: 'errors.signup_closed' } }))
    expect(pill()).toBeNull()
    expect(textOf(screen.getByRole('alert'))).toContain(ru.errors.signup_closed)
    expect(joinButton()?.hasAttribute('aria-busy')).toBe(false)
    expect(document.activeElement).toBe(joinButton())
  })

  it('goes back when the connection breaks', async () => {
    actions.joinInitiative.mockRejectedValue(new TypeError('Failed to fetch'))
    show()
    tap(joinButton())
    await waitFor(() => expect(textOf(screen.getByRole('alert'))).toContain(ru.errors.generic))
    expect(joinButton()).not.toBeNull()
  })

  it('says that the last place went to somebody else', async () => {
    actions.joinInitiative.mockResolvedValue(answer('waitlisted', 4))
    show()
    tap(joinButton())
    await waitFor(() => expect(textOf(status())).toContain(t.raceWaitlisted))
    expect(textOf(pill())).toContain(t.status.waitlisted)
    expect(textOf(screen.getByTestId('volunteer-wait-position'))).toContain('4')
  })

  it('joins the waitlist of a full action and says the place in line', async () => {
    actions.joinInitiative.mockResolvedValue(answer('waitlisted', 2))
    show({ initiative: { ...target, taken: 30 } })
    tap(screen.getByTestId('volunteer-waitlist-button'))
    await waitFor(() => expect(textOf(status())).toContain('Место в очереди: 2'))
    expect(textOf(pill())).toContain(t.status.waitlisted)
  })

  it('undo in the toast leaves again and brings the button back with the focus', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    show()
    tap(joinButton())
    tap(await screen.findByRole('button', { name: t.undo }))
    await waitFor(() => expect(textOf(status())).toContain(t.leftToast))
    expect(actions.leaveInitiative).toHaveBeenCalledExactlyOnceWith({ initiativeId: 'i-1' })
    expect(pill()).toBeNull()
    expect(document.activeElement).toBe(joinButton())
  })

  it('keeps the pill when the undo fails', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    actions.leaveInitiative.mockResolvedValue({ ok: false, error: { key: 'errors.cannot_leave_after_attendance' } })
    show()
    tap(joinButton())
    tap(await screen.findByRole('button', { name: t.undo }))
    await waitFor(() => expect(textOf(screen.getByRole('alert'))).toContain(ru.errors.cannot_leave_after_attendance))
    await waitFor(() => expect(textOf(pill())).toContain(t.status.registered)) // the message can be a moment earlier
  })

  it('the toast with the undo stays for 6 s', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    vi.useFakeTimers()
    show()
    fireEvent.click(joinButton()!)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(textOf(status())).toContain(t.joinedToast)
    await act(() => vi.advanceTimersByTimeAsync(5900))
    expect(textOf(status())).toContain(t.joinedToast)
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(textOf(status())).toBe('')
  })

  it('follows the page once it brings a newer state', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    const { rerender } = show()
    tap(joinButton())
    await waitFor(() => expect(pill()).not.toBeNull())
    rerender(inIntl(page({ viewer: 'registered' })))
    expect(textOf(pill())).toContain(t.status.registered)
    rerender(inIntl(page({ viewer: 'none' }))) // cancelled somewhere else
    expect(pill()).toBeNull()
    expect(joinButton()).not.toBeNull()
  })
})

describe('JoinButton: the school first', () => {
  it('opens «Подтверди школу» for an unconfirmed student and writes nothing', () => {
    show({ viewer: 'unconfirmed' })
    fireEvent.click(screen.getByRole('button', { name: t.verifyToJoin }))
    expect(screen.getByTestId('confirm-school-sheet').hasAttribute('open')).toBe(true)
    expect(actions.joinInitiative).not.toHaveBeenCalled()
  })

  it('opens it too when only the server knows that the school is missing', async () => {
    actions.joinInitiative.mockResolvedValue({ ok: false, error: { key: 'errors.only_verified_students' } })
    show()
    tap(joinButton())
    await waitFor(() => expect(screen.getByTestId('confirm-school-sheet').hasAttribute('open')).toBe(true))
    expect(screen.queryByTestId('toast')).toBeNull()
  })
})

describe('JoinButton: an action at the same time', () => {
  it('asks first and joins only after «Всё равно записаться»', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    show({ overlapTitle: 'Концерт' })
    tap(joinButton())
    const sheet = screen.getByTestId('volunteer-overlap-sheet')
    expect(textOf(sheet)).toContain('В это время у тебя уже есть «Концерт».')
    expect(actions.joinInitiative).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: t.joinAnyway }))
    await waitFor(() => expect(actions.joinInitiative).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(pill()).not.toBeNull())
  })

  it('does nothing after «Отмена»', async () => {
    show({ overlapTitle: 'Концерт' })
    tap(joinButton())
    fireEvent.click(screen.getByTestId('confirm-sheet-cancel'))
    await waitFor(() => expect(screen.queryByTestId('volunteer-overlap-sheet')).toBeNull())
    expect(actions.joinInitiative).not.toHaveBeenCalled()
  })
})

describe('JoinButton: the first registration on this device', () => {
  beforeEach(() => localStorage.clear())

  it('gets its moment once; the toast with the undo comes after it', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    show()
    tap(joinButton())
    const moment = await screen.findByRole('dialog', { name: t.celebrate.firstJoinTitle })
    expect(textOf(moment)).toContain(t.celebrate.firstJoinBody)
    expect(localStorage.getItem('qadam:celebrated:first_join')).not.toBeNull()
    expect(screen.queryByTestId('toast')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: t.celebrate.firstJoinAction }))
    expect(screen.queryByTestId('celebration-screen')).toBeNull()
    expect(textOf(status())).toContain(t.joinedToast)
    tap(screen.getByRole('button', { name: t.undo }))
    await waitFor(() => expect(joinButton()).not.toBeNull())
    tap(joinButton())
    await waitFor(() => expect(textOf(status())).toContain(t.joinedToast))
    expect(screen.queryByTestId('celebration-screen')).toBeNull()
  })

  it('a place on the waitlist is no reason to celebrate yet', async () => {
    actions.joinInitiative.mockResolvedValue(answer('waitlisted', 1))
    show()
    tap(joinButton())
    await waitFor(() => expect(pill()).not.toBeNull())
    expect(screen.queryByTestId('celebration-screen')).toBeNull()
    expect(localStorage.getItem(FIRST_JOIN_KEY)).toBeNull()
  })

  it('survives the button: a page that swaps the join block keeps the moment in its own host', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    const swap = (joined: boolean) => (
      <ToastProvider>
        {joined ? <p>В списке</p> : <JoinButton initiative={target} viewer="none" entry="detail" size="lg" />}
        <FirstJoinCelebration />
        <Toaster />
      </ToastProvider>
    )
    const { rerender } = renderWithIntl(swap(false))
    tap(joinButton())
    await screen.findByTestId('celebration-screen')
    rerender(inIntl(swap(true)))
    expect(screen.getAllByTestId('celebration-screen')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: t.celebrate.firstJoinAction }))
    expect(textOf(status())).toContain(t.joinedToast)
  })

  it('without another host the toast still comes', async () => {
    actions.joinInitiative.mockResolvedValue(answer('registered'))
    const swap = (joined: boolean) => (
      <ToastProvider>
        {!joined && <JoinButton initiative={target} viewer="none" entry="detail" size="lg" />}
        <Toaster />
      </ToastProvider>
    )
    const { rerender } = renderWithIntl(swap(false))
    tap(joinButton())
    await screen.findByTestId('celebration-screen')
    rerender(inIntl(swap(true)))
    expect(screen.queryByTestId('celebration-screen')).toBeNull()
    expect(textOf(status())).toContain(t.joinedToast)
  })
})
