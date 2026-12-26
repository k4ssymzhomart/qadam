import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { redirect } from 'next/navigation'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { saveHackathon as Save, deleteHackathon as Delete } from '@/features/hackathons/actions'
import type { HackathonBuilderProps } from '@/features/hackathons/components/hackathon-builder'
import type { HackathonFormValues } from '@/features/hackathons/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, Navigates, renderWithIntl } from '../render'

// «Новый хакатон» and «Изменить хакатон» (P4-S13): every mistake at once, what is locked, and what happens to an answer.
const saveHackathon = vi.fn<typeof Save>()
const deleteHackathon = vi.fn<typeof Delete>()
vi.mock('@/features/hackathons/actions', () => ({ saveHackathon, deleteHackathon }))
const router = { replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  usePathname: () => '/teacher/hackathons',
  useRouter: () => router,
}))
const { HackathonBuilder } = await import('@/features/hackathons/components/hackathon-builder')

const t = ru.hackathons.builder
const EMPTY: HackathonFormValues = {
  id: null,
  title: '',
  summary: '',
  description: '',
  registrationOpensAt: '',
  registrationClosesAt: '',
  startsAt: '',
  endsAt: '',
  submissionDeadline: '',
  minTeamSize: 2,
  maxTeamSize: 5,
  maxTeams: null,
  partnerId: null,
  visibility: 'school',
}
const FILLED: HackathonFormValues = {
  ...EMPTY,
  title: 'BINOM Hack',
  startsAt: '2027-01-20T10:00',
  endsAt: '2027-01-21T18:00',
}
const STORED = { ...FILLED, id: 'h-1' }
const BEGUN = [
  'registrationOpensAt',
  'registrationClosesAt',
  'startsAt',
  'minTeamSize',
  'maxTeamSize',
  'maxTeams',
] as const

const page = (over: Partial<HackathonBuilderProps> = {}) => (
  <ToastProvider>
    <Navigates>
      <HackathonBuilder
        start={EMPTY}
        status={null}
        partners={[{ id: 'p-1', name: 'Фонд' }]}
        locked={[]}
        now="2026-12-26T15:00"
        exit="/exit"
        {...over}
      />
    </Navigates>
    <Toaster />
  </ToastProvider>
)
const show = (over: Partial<HackathonBuilderProps> = {}) => {
  const { rerender } = renderWithIntl(page(over))
  return (changed: Partial<HackathonBuilderProps>) => rerender(inIntl(page(changed)))
}
const by = <E extends HTMLElement = HTMLInputElement>(id: string) => screen.getByTestId<E>(id)
const has = (id: string) => screen.queryByTestId(id) !== null
const type = (id: string, value: string) => fireEvent.change(by(id), { target: { value } })
const press = async (target: string | HTMLElement) => {
  fireEvent.click(typeof target === 'string' ? by(target) : target)
  await act(async () => {})
}
/** Leaves the extra step of the leave guard first, so the action runs a moment after the tap */
const publish = async (times = 1) => {
  await waitFor(() => expect(by('hb-publish').getAttribute('aria-busy')).not.toBe('true'))
  await press('hb-publish')
  await waitFor(() => expect(saveHackathon).toHaveBeenCalledTimes(times))
  return saveHackathon.mock.lastCall![0]
}
const invalid = (id: string) => by(id).getAttribute('aria-invalid') === 'true'
const mistakes = () => within(by('error-summary')).getAllByRole('link').map(textOf)
const toasts = () => screen.queryAllByTestId('toast').map(textOf)
const redirects = (to: string) => async () => redirect(to, 'replace' as never)
const refusal = (key: string, field?: string, values?: Record<string, string>) => ({
  ok: false as const,
  error: { key, ...(field && { field }), ...(values && { values }) },
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {}) // React reports what a boundary has caught
  saveHackathon.mockImplementation(redirects('/hackathons/h-1'))
  deleteHackathon.mockImplementation(redirects('/teacher/hackathons'))
})
afterEach(() => vi.restoreAllMocks())

describe('what is wrong', () => {
  it('names every field at once, top to bottom, and starts at the first', async () => {
    show()
    await press('hb-publish')
    expect(saveHackathon).not.toHaveBeenCalled()
    expect(by('error-summary').textContent).toContain('Проверьте поля: 3')
    // A text that does not say where gets the name of its field
    expect(mistakes()).toEqual([t.errTitle, `${t.start} · ${t.errDate}`, `${t.end} · ${t.errDate}`])
    expect(['hb-title', 'hb-start', 'hb-end', 'hb-reg-from', 'hb-deadline'].map(invalid)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ])
    await waitFor(() => expect(document.activeElement).toBe(by('hb-title')))

    const before = window.history.length
    fireEvent.click(screen.getByRole('link', { name: `${t.end} · ${t.errDate}` }))
    expect(document.activeElement).toBe(by('hb-end'))
    expect(window.history.length).toBe(before)
  })

  it('says it at the half of a date that is missing', async () => {
    show({ start: { ...FILLED, startsAt: '' } })
    type('hb-start', '2027-01-20')
    await press('hb-publish')
    expect([invalid('hb-start'), invalid('hb-start-time')]).toEqual([false, true])
    const link = screen.getByRole('link', { name: `${t.start} · ${t.errDate}` })
    expect(link.getAttribute('href')).toBe('#hb-start-time')
    type('hb-start-time', '10:00')
    expect(invalid('hb-start-time')).toBe(false)
    expect(mistakes()).toHaveLength(1) // the list stays until the next attempt, or the form would jump
    expect(await publish()).toMatchObject({ startsAt: '2027-01-20T10:00' })
  })

  it('judges the dates against each other', async () => {
    show({
      start: {
        ...FILLED,
        endsAt: '2027-01-20T10:00',
        registrationClosesAt: '2027-01-20T10:01',
        minTeamSize: 5,
        maxTeamSize: 4,
      },
    })
    await press('hb-publish')
    expect(mistakes()).toEqual([t.errRegistration, t.errEnd, t.errTeamSize])
    type('hb-end', '2027-01-22')
    type('hb-reg-to', '2027-01-19')
    type('hb-deadline', '2027-01-23')
    type('hb-deadline-time', '12:00')
    // «Минимум не может быть больше максимума» goes with either of the two
    fireEvent.click(screen.getAllByRole('button', { name: ru.ui.increase }).at(-1)!)
    expect(screen.queryAllByText(t.errTeamSize)).toHaveLength(1)
    await press('hb-publish')
    expect(mistakes()).toEqual([t.errDeadline])
  })

  it('does not lose a limit that is no number', async () => {
    show({ start: FILLED })
    type('hb-max-teams', 'десять')
    await press('hb-publish')
    expect(mistakes()).toEqual([`${t.maxTeams} · ${t.errMaxTeams}`])
    expect(by('hb-max-teams').value).toBe('десять')
    type('hb-max-teams', ' 12 ')
    expect(await publish()).toMatchObject({ maxTeams: 12 })
  })

  it('puts what the server has found at its field and keeps what was typed', async () => {
    saveHackathon.mockResolvedValue(refusal('hackathons.builder.errMaxBelowTeam', 'maxTeamSize', { n: '4' }))
    show({ start: STORED, status: 'registration_open' })
    type('hb-title', 'Другое имя')
    await publish()
    await waitFor(() => expect(has('error-summary')).toBe(true))
    expect(mistakes()).toEqual(['В одной из зарегистрированных команд участников: 4. Меньше нельзя.'])
    expect(invalid('hb-max')).toBe(true)
    expect(by('hb-title').value).toBe('Другое имя')
    expect(toasts()).toEqual([])
  })

  it('shows that field again after the browser has scrolled to where the form was sent', async () => {
    let answer: (answer: Awaited<ReturnType<typeof Save>>) => void
    saveHackathon.mockReturnValue(new Promise((resolve) => void (answer = resolve)))
    show({ start: FILLED })
    await publish()
    const order: string[] = []
    by('hb-start').focus = () => order.push('focus')
    by('hb-start').scrollIntoView = () => order.push('into view')
    // In a browser this comes from the step back in the history, right after the answer
    requestAnimationFrame(() => order.push('scrolled away'))
    await act(async () => answer(refusal('hackathons.builder.errRegistrationPast', 'startsAt')))
    await waitFor(() => expect(order.at(-1)).toBe('into view'))
    await waitFor(() => expect(order).toEqual(['focus', 'into view', 'scrolled away', 'into view']))
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
})

describe('publishing', () => {
  it('sends what stands in the form, and the next page says it', async () => {
    show()
    type('hb-title', 'BINOM Hack')
    type('hb-summary', 'Решения для города')
    type('hb-start', '2027-01-20')
    type('hb-start-time', '10:00')
    type('hb-end', '2027-01-21')
    type('hb-end-time', '18:00')
    await press('hb-visibility-public')
    await press('hb-open-now')
    await press('hb-publish')
    await waitFor(() => expect(has('next-page')).toBe(true))
    expect(saveHackathon.mock.calls).toEqual([
      [{ ...FILLED, summary: 'Решения для города', visibility: 'public', openRegistrationNow: true }],
    ])
    expect(toasts()).toEqual([t.published])
  })

  it('offers to open the registration only when it begins now', async () => {
    show({ start: FILLED })
    await press('hb-open-now')
    expect(by('hb-open-now').getAttribute('aria-checked')).toBe('true')
    type('hb-reg-from', '2027-01-02')
    type('hb-reg-from-time', '09:00')
    expect(by('hb-open-now').getAttribute('aria-checked')).toBe('false')
    expect(by<HTMLButtonElement>('hb-open-now').disabled).toBe(true)
    expect(screen.queryByText(t.openNowLater)).not.toBeNull()
    expect(await publish()).toMatchObject({ openRegistrationNow: false })
  })

  it('says at the date why a registration that is over does not open, and names the date in the list', async () => {
    saveHackathon.mockResolvedValue(refusal('hackathons.builder.errRegistrationPast', 'startsAt'))
    show({ start: { ...FILLED, startsAt: '2026-01-20T10:00' } }) // the wrong year
    await press('hb-open-now')
    await publish()
    await waitFor(() => expect(has('error-summary')).toBe(true))
    expect(mistakes()).toEqual([`${t.start} · ${t.errRegistrationPast}`])
    expect(invalid('hb-start')).toBe(true)
    expect(by('hb-open-now').getAttribute('aria-checked')).toBe('true')
  })

  it('leads to the hackathon when only its registration did not open', async () => {
    saveHackathon.mockResolvedValue({ ...refusal('hackathons.builder.openFailed'), savedId: 'h-7' })
    show({ start: FILLED })
    await press('hb-open-now')
    await press('hb-publish')
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/hackathons/h-7'))
    expect(toasts()).toEqual([t.openFailed])
    // The form is on its way out: a second tap would make a second hackathon
    await press('hb-publish')
    expect(saveHackathon).toHaveBeenCalledOnce()
  })

  it('keeps the form after a lost answer', async () => {
    saveHackathon.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    show({ start: FILLED })
    type('hb-summary', 'Коротко')
    await publish()
    await waitFor(() => expect(toasts()).toEqual([ru.errors.generic]))
    expect(by('hb-summary').value).toBe('Коротко')
    await publish(2)
    await waitFor(() => expect(has('next-page')).toBe(true))
    expect(saveHackathon.mock.calls[1]).toEqual(saveHackathon.mock.calls[0])
  })
})

describe('an edit', () => {
  it('has no «Сразу открыть регистрацию»: the page of the hackathon does that', async () => {
    show({ start: STORED, status: 'announced', exit: '/hackathons/h-1' })
    expect(has('hb-open-now')).toBe(false)
    expect(textOf(by('hb-publish'))).toBe(t.save)
    type('hb-title', 'BINOM Hack 2')
    expect(await publish()).toEqual({
      ...STORED,
      title: 'BINOM Hack 2',
      openRegistrationNow: false,
      changed: ['title'],
    })
    await waitFor(() => expect(has('next-page')).toBe(true))
    expect(toasts()).toEqual([ru.ui.saved])
  })

  it('takes over what a colleague has saved, with what was typed here on top of it', async () => {
    const rerender = show({ start: STORED, status: 'in_progress', locked: BEGUN })
    type('hb-title', 'Другое имя')
    type('hb-max-teams', 'x') // locked: never counted
    const theirs = { ...STORED, submissionDeadline: '2027-01-21T16:00', summary: 'Коллега', title: 'Имя коллеги' }
    rerender({ start: theirs, status: 'in_progress', locked: BEGUN })
    expect([by('hb-title').value, by('hb-summary').value]).toEqual(['Другое имя', 'Коллега'])
    expect([by('hb-deadline').value, by('hb-deadline-time').value]).toEqual(['2027-01-21', '16:00'])
    expect(await publish()).toEqual({
      ...theirs,
      title: 'Другое имя',
      openRegistrationNow: false,
      changed: ['title'],
    })
  })

  it('locks what the teams already play by', () => {
    const rerender = show({ start: STORED, status: 'registration_open' })
    expect(has('hb-locked')).toBe(false)
    type('hb-start-time', '12:00')
    type('hb-title', 'Другое имя')

    // Somebody has started it meanwhile: a locked field shows what the database has, the others keep what was typed
    rerender({ start: STORED, status: 'in_progress', locked: BEGUN })
    expect(textOf(by('hb-locked'))).toBe(t.lockedRunning)
    expect(by('hb-start-time').value).toBe('10:00')
    expect(by('hb-title').value).toBe('Другое имя')
    const disabled = (id: string) => by(id).disabled
    expect(['hb-reg-from', 'hb-reg-to-time', 'hb-start', 'hb-min', 'hb-max', 'hb-max-teams'].map(disabled)).toEqual(
      Array(6).fill(true),
    )
    expect(['hb-title', 'hb-description', 'hb-end', 'hb-deadline'].map(disabled)).toEqual(Array(4).fill(false))

    rerender({ start: STORED, status: 'judging', locked: [...BEGUN, 'endsAt', 'submissionDeadline'] })
    expect(textOf(by('hb-locked'))).toBe(t.lockedOver)
    expect(['hb-end', 'hb-deadline-time'].map(disabled)).toEqual([true, true])
  })
})

describe('deleting', () => {
  const ask = async (status: HackathonBuilderProps['status'] = 'announced') => {
    show({ start: STORED, status })
    await press('hb-delete')
  }
  const confirm = () => press(within(by('hb-delete-sheet')).getByTestId('confirm-sheet-confirm'))

  it('is there only while the hackathon is announced', () => {
    const rerender = show()
    expect(has('hb-delete')).toBe(false)
    rerender({ start: STORED, status: 'announced' })
    expect(has('hb-delete')).toBe(true)
    rerender({ start: STORED, status: 'registration_open' })
    expect(has('hb-delete')).toBe(false)
  })

  it('asks first, and the list says that it is done', async () => {
    await ask()
    expect(deleteHackathon).not.toHaveBeenCalled()
    await confirm()
    await waitFor(() => expect(has('next-page')).toBe(true))
    expect(deleteHackathon.mock.calls).toEqual([[{ id: 'h-1' }]])
    expect(toasts()).toEqual([t.deleted])
  })

  it('ends the question when it is refused, but not when the answer got lost', async () => {
    deleteHackathon.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await ask()
    await confirm()
    await waitFor(() => expect(screen.queryByText(ru.errors.generic)).not.toBeNull())
    expect(by<HTMLDialogElement>('hb-delete-sheet').open).toBe(true)

    deleteHackathon.mockResolvedValue(refusal('hackathons.builder.errDelete'))
    await confirm()
    await waitFor(() => expect(has('hb-delete-sheet')).toBe(false))
    expect(toasts()).toEqual([t.errDelete])
  })
})

describe('leaving', () => {
  const close = () => screen.getAllByLabelText(ru.ui.close)[0]!

  it('goes at once while nothing is typed', () => {
    show()
    expect(close().getAttribute('href')).toBe('/exit')
  })

  it('asks when something would be lost', async () => {
    show()
    type('hb-title', 'Почти готово')
    const question = () => by<HTMLDialogElement>('hb-discard')
    await press(close())
    expect(question().open).toBe(true)
    await press(within(question()).getByTestId('confirm-sheet-cancel'))
    await waitFor(() => expect(question().open).toBe(false))
    expect(by('hb-title').value).toBe('Почти готово')
    expect(router.replace).not.toHaveBeenCalled()

    await press(close())
    await press(within(question()).getByTestId('confirm-sheet-confirm'))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/exit'))
  })

  it('does not ask when what was typed is gone again', () => {
    show({ start: STORED, status: 'announced' })
    type('hb-title', 'Другое')
    type('hb-title', STORED.title)
    expect(close().tagName).toBe('A')
  })
})
