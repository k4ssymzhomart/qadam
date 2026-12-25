import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { InitiativeFormProps } from '@/features/volunteer/components/initiative-form'
import { NEW_ACTION, type FormValues } from '@/features/volunteer/form-values'
import type { SaveResult } from '@/features/volunteer/schemas'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

const saveInitiative = vi.fn<(input: Record<string, unknown>) => Promise<SaveResult>>()
vi.mock('@/features/volunteer/actions', () => ({ saveInitiative }))
const router = { replace: vi.fn(), push: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  usePathname: () => '/teacher/initiatives/new',
  useRouter: () => router,
}))
const { InitiativeForm } = await import('@/features/volunteer/components/initiative-form')

const texts = ru.volunteer.form
const staff = ru.teacher.initiatives
const filled: FormValues = {
  ...NEW_ACTION,
  title: 'Уборка двора',
  description: 'Берём перчатки и воду.',
  category: 'ecology',
  date: '2027-01-09',
  startTime: '10:00',
  location: 'Двор',
}
const saved = (over = {}): SaveResult => ({
  ok: true,
  data: { id: 'i-1', status: 'published', coordinatorsFailed: 0, ...over },
})
const formWith = (over: Partial<InitiativeFormProps> = {}) => (
  <ToastProvider>
    <InitiativeForm
      audience="staff"
      id={null}
      status={null}
      registered={0}
      start={NEW_ACTION}
      today="2026-12-25"
      exit="/exit"
      saved="/saved"
      returnedReason={null}
      curators={[]}
      students={[{ id: 's-1', name: 'Дана Омарова', meta: '9 класс' }]}
      partners={[{ id: 'p-1', name: 'Фонд' }]}
      mayActAsSchool={false}
      organiser={{ schoolName: 'BINOM', proposedByStudent: false, curatorLabel: null, organizerLabel: 'Гульнара' }}
      words={{ weekdays: [...'0123456'], months: [...'abcdefghijkl'], pattern: '{w}, {d} {m}, {t}', decimal: ',' }}
      {...over}
    />
    <Toaster />
  </ToastProvider>
)
const show = (over: Partial<InitiativeFormProps> = {}) => renderWithIntl(formWith(over))
const field = (name: string) => screen.getByTestId<HTMLInputElement>(`initiative-form-${name}`)
const has = (name: string) => screen.queryByTestId(`initiative-form-${name}`) !== null
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })
const press = async (name: 'submit' | 'draft') => {
  fireEvent.click(field(name))
  await act(async () => {})
}
const sent = () => saveInitiative.mock.lastCall![0]
const refusal = (key: string, field: string, ...more: { key: string; field: string }[]): SaveResult => ({
  ok: false,
  error: { key, field, more },
})

beforeEach(() => {
  vi.clearAllMocks()
  saveInitiative.mockResolvedValue(saved())
})

describe('a refused form', () => {
  it('lists every wrong field, keeps what was typed and puts the focus into the first one', async () => {
    saveInitiative.mockResolvedValue(
      refusal('volunteer.form.errors.description', 'description', {
        key: 'volunteer.form.errors.category',
        field: 'category',
      }),
    )
    show()
    type('title', 'Уборка двора')
    await press('submit')
    const summary = screen.getByTestId('error-summary')
    expect(summary.textContent).toContain('Проверьте поля: 2')
    expect(field('title').value).toBe('Уборка двора')
    await waitFor(() => expect(document.activeElement).toBe(field('description')))
    // the summary leads to the radio group as well, without an entry in the history
    const before = window.history.length
    fireEvent.click(screen.getByRole('link', { name: texts.errors.category }))
    expect(document.activeElement).toBe(document.getElementById('initiative-form-category'))
    expect(window.history.length).toBe(before)
  })

  it('names the day and the time in one message, at the one that is missing', async () => {
    saveInitiative.mockResolvedValue(refusal('volunteer.form.errors.date', 'date'))
    show({ start: { ...filled, startTime: '' } })
    await press('submit')
    expect(field('startTime').getAttribute('aria-invalid')).toBe('true')
    expect(field('date').getAttribute('aria-invalid')).not.toBe('true')
    type('startTime', '11:00')
    expect(field('startTime').getAttribute('aria-invalid')).not.toBe('true')
  })

  it('goes on with the draft that a refused publication has left', async () => {
    saveInitiative.mockResolvedValueOnce({
      ...refusal('errors.adult_on_site_required', 'adultOnSite'),
      draftId: 'd-1',
    } as never)
    show({ start: { ...filled, offCampus: true } })
    type('title', 'Уборка парка')
    await press('submit')
    expect(screen.getByText(texts.draftKept)).toBeTruthy()
    expect(sent().id).toBeUndefined()
    // nothing is lost any more: the X just leaves
    expect(screen.getAllByRole('link', { name: ru.ui.close })[0]!.getAttribute('href')).toBe('/exit')
    fireEvent.click(field('adultOnSite'))
    await press('submit')
    expect(sent()).toMatchObject({ id: 'd-1', intent: 'publish', adultOnSite: true })
    expect(screen.queryByText(texts.draftKept)).toBeNull()
    expect(screen.getByText(staff.published)).toBeTruthy()
  })
})

describe('a lost answer', () => {
  it('is followed by an attempt for the same action', async () => {
    saveInitiative.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    show({ start: filled })
    await press('submit')
    const first = sent()
    expect(first.newId).toMatch(/^[\da-f]{8}-/)
    expect(screen.getByText(ru.errors.generic)).toBeTruthy()
    await press('submit')
    expect(sent()).toMatchObject({ newId: first.newId, intent: 'publish' })
    expect(sent()).not.toHaveProperty('id')
    expect(screen.getByText(staff.published)).toBeTruthy()
  })

  it('does not hide that the first attempt had published the action', async () => {
    saveInitiative.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    show({ start: filled })
    await press('submit')
    await press('draft')
    expect(screen.getByText(staff.published)).toBeTruthy()
    expect(screen.queryByText(texts.draftSaved)).toBeNull()
  })
})

describe('an action that somebody else changes meanwhile', () => {
  const pending = { id: 'i-1', status: 'pending_approval', start: filled, version: 'v1' } as const

  it('gets only the fields that were changed here', async () => {
    show(pending)
    type('title', 'Кормушки')
    type('startTime', '12:00')
    await press('draft')
    expect(sent()).toMatchObject({ id: 'i-1', version: 'v1', changed: ['title', 'startTime'], intent: 'draft' })
    expect(sent()).not.toHaveProperty('newId')
  })

  it('is shown as it is now, with what was typed here on top', async () => {
    const { rerender } = show(pending)
    type('title', 'Кормушки')
    saveInitiative.mockResolvedValue({ ok: false, error: { key: 'teacher.initiatives.changed' } })
    await press('submit')
    rerender(inIntl(formWith({ ...pending, start: { ...filled, location: 'Парк', title: 'Чужое' }, version: 'v2' })))
    expect(screen.getByText(staff.changed)).toBeTruthy()
    expect([field('title').value, field('location').value]).toEqual(['Кормушки', 'Парк'])
    saveInitiative.mockResolvedValue(saved())
    await press('submit')
    expect(sent()).toMatchObject({ version: 'v2', changed: ['title'], location: 'Парк' })
    expect(screen.getByText(staff.approved)).toBeTruthy()
  })
})

describe('the fields', () => {
  it('keep what was filled in before the scripts were there', async () => {
    const start = { ...filled, title: '', category: null, offCampus: true }
    const container = document.createElement('div')
    document.body.append(container)
    container.innerHTML = renderToString(inIntl(formWith({ start })))
    const early = (selector: string) => container.querySelector<HTMLInputElement>(selector)!
    early('[data-testid="initiative-form-title"]').value = 'Ранний заголовок'
    early('[data-testid="initiative-form-durationHours"]').value = '5'
    early('#initiative-form-capacity').value = '12'
    early('[name="initiative-form-category"][value="animals"]').checked = true
    early('[data-testid="initiative-form-adultOnSite"]').checked = true
    early('[data-testid="initiative-form-visibility-public"]').checked = true
    const { unmount } = render(inIntl(formWith({ start })), { container, hydrate: true })
    await act(async () => {})
    type('description', 'Берём перчатки, воду и пакеты.')
    expect(field('title').value).toBe('Ранний заголовок')
    await press('submit')
    expect(sent()).toMatchObject({
      title: 'Ранний заголовок',
      description: 'Берём перчатки, воду и пакеты.',
      durationHours: 5,
      capacity: 12,
      category: 'animals',
      offCampus: true,
      adultOnSite: true,
      visibility: 'public',
    })
    unmount()
    container.remove()
  })

  it('leave with the format and the limit that need them', () => {
    show()
    expect([has('location'), has('onlineUrl'), has('adultOnSite'), has('waitlistEnabled')]).toEqual([
      true,
      false,
      false,
      true,
    ])
    fireEvent.click(screen.getByTestId('initiative-form-place-off'))
    expect(has('adultOnSite')).toBe(true)
    fireEvent.click(screen.getByTestId('initiative-form-format-online'))
    expect([has('location'), has('onlineUrl'), has('adultOnSite')]).toEqual([false, true, false])
    type('capacity', '12')
    fireEvent.blur(field('capacity'))
    fireEvent.click(field('capacity-none'))
    expect([has('capacity'), has('waitlistEnabled')]).toEqual([false, false])
    fireEvent.click(field('capacity-none'))
    expect(field('capacity').value).toBe('12')
  })

  it('of a student have no coordinators, partner, visibility or adult', async () => {
    show({ audience: 'student', start: { ...filled, offCampus: true } })
    for (const name of ['coordinatorIds', 'partnerId', 'visibility', 'adultOnSite', 'organizedBySchool', 'preview'])
      expect(has(name), name).toBe(false)
    expect(has('preferredCuratorId')).toBe(true)
    expect(field('submit').textContent).toContain(ru.volunteer.sendToTeacher)
    saveInitiative.mockResolvedValue(saved({ status: 'pending_approval' }))
    await press('submit')
    expect(sent()).toMatchObject({ intent: 'submit' })
    expect(screen.getByTestId('proposal-sent').textContent).toContain(texts.sent)
    expect(document.activeElement?.tagName).toBe('H1')
  })

  it('offer «Организатор: школа» only to who may act for the school', () => {
    const { unmount } = show()
    expect(has('organizedBySchool')).toBe(false)
    unmount()
    show({ mayActAsSchool: true })
    fireEvent.click(field('organizedBySchool'))
    expect(field('preview').textContent).toContain('BINOM')
  })

  it('show the card while they are filled in', () => {
    show()
    expect(field('preview').textContent).toContain(texts.title)
    type('title', 'Кормушки')
    type('date', '2027-01-09')
    type('startTime', '10:00')
    expect(field('preview').textContent).toContain('Кормушки')
    expect(field('preview').textContent).toContain('6, 9 a, 10:00')
  })

  it('take a number over with Enter instead of sending an older one', async () => {
    show({ start: filled })
    field('capacity').focus()
    type('capacity', '7')
    expect(fireEvent.keyDown(field('capacity'), { key: 'Enter' })).toBe(false)
    await press('submit')
    expect(sent().capacity).toBe(7)
  })
})

describe('after saving', () => {
  it('a draft with coordinators says that they were not kept', async () => {
    show({ start: { ...filled, coordinatorIds: ['s-1'] } })
    saveInitiative.mockResolvedValue(saved({ status: 'draft' }))
    await press('draft')
    expect(sent().intent).toBe('draft')
    expect(screen.getByText(staff.draftNoCoordinators)).toBeTruthy()
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/saved'))
  })

  it('sends fewer places than have signed up as they were typed, and names the number that is needed', async () => {
    show({ start: filled, status: 'published', id: 'i-1', registered: 12 })
    type('capacity', '5')
    fireEvent.blur(field('capacity'))
    saveInitiative.mockResolvedValue({
      ok: false,
      error: { key: 'volunteer.form.errors.capacity', field: 'capacity', values: { n: '12' } },
    })
    await press('submit')
    expect(sent()).toMatchObject({ capacity: 5 })
    expect(screen.getAllByText(texts.errors.capacity.replace('{n}', '12'))).toHaveLength(2)
    expect(field('capacity').value).toBe('5')
  })

  it('a refusal without a field becomes a toast with its number', async () => {
    show({ start: filled })
    saveInitiative.mockResolvedValue({
      ok: false,
      error: { key: 'volunteer.form.errors.capacity', values: { n: '7' } },
    })
    await press('submit')
    expect(screen.getByText(texts.errors.capacity.replace('{n}', '7'))).toBeTruthy()
  })

  it('a publication says which coordinators are missing', async () => {
    show({ start: filled })
    saveInitiative.mockResolvedValue(saved({ coordinatorsFailed: 2 }))
    await press('submit')
    expect(screen.getByText(staff.coordinatorsFailed.replace('{n}', '2'))).toBeTruthy()
  })

  it('warns about the notice only for a time or place of an action somebody has joined', () => {
    show({ start: filled, status: 'published', id: 'i-1', registered: 2 })
    expect(field('submit').textContent).toContain(texts.save)
    expect([has('draft'), has('coordinatorIds')]).toEqual([false, false])
    type('title', 'Иначе')
    expect(has('change-notice')).toBe(false)
    type('startTime', '12:00')
    expect(field('change-notice').textContent).toBe(texts.changeNotice)
  })
})

describe('leaving with something typed', () => {
  const asks = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('asks on the X, in the browser and on the back button', async () => {
    show()
    expect(asks()).toBe(false)
    type('title', 'Уборка')
    expect(asks()).toBe(true)
    fireEvent.click(screen.getAllByRole('button', { name: ru.ui.close })[0]!)
    expect(screen.getByTestId('initiative-form-discard').textContent).toContain(texts.discardTitle)
    fireEvent.click(screen.getByRole('button', { name: texts.discardStay }))
    await waitFor(() => expect(screen.getByTestId('initiative-form-discard').hasAttribute('open')).toBe(false))
    expect(field('title').value).toBe('Уборка')

    act(() => void window.dispatchEvent(new PopStateEvent('popstate', { state: { next: true } })))
    expect(screen.getByTestId('initiative-form-discard').hasAttribute('open')).toBe(true)
    fireEvent.click(screen.getByTestId('confirm-sheet-confirm'))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/exit'))
    expect(asks()).toBe(false)
  })
})
