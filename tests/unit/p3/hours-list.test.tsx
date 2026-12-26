// «Часы волонтёрства» on /me and the report to the curator (P3-S19, P3-S21).
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { HoursCard } from '@/features/profile/components/hours-card'
import type { HoursRow } from '@/features/profile/hours'
import type { MyHours } from '@/features/profile/hours-queries'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { textOf } from './text-of'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => '/me',
  unstable_rethrow: () => {},
}))
const disputeHours = vi.fn<(input: unknown) => Promise<ActionResult>>()
vi.mock('@/features/volunteer/actions', () => ({ disputeHours }))

const { HoursList } = await import('@/features/profile/components/hours-list')

const t = ru.home.hours
const row = (signupId: string, over: Partial<HoursRow> = {}): HoursRow => ({
  signupId,
  title: `Акция ${signupId}`,
  dateLabel: '19 декабря',
  hoursLabel: '2,5',
  confirmed: true,
  curator: 'Гульнара С.',
  canReport: true,
  reported: false,
  ...over,
})
const page = (rows: HoursRow[]) => (
  <ToastProvider>
    <section>
      <h2>{t.title}</h2>
      <HoursList rows={rows} />
    </section>
    <Toaster />
  </ToastProvider>
)
const rows = () => screen.getAllByTestId('hours-row')
const field = () => screen.getByTestId<HTMLTextAreaElement>('dispute-message')
const send = () => fireEvent.click(screen.getByTestId('dispute-send'))
const write = (value: string) => fireEvent.change(field(), { target: { value } })
const report = (index = 0) => {
  const menu = within(rows()[index]!).getByTestId('hours-row-menu')
  menu.focus()
  fireEvent.click(menu)
  const item = within(rows()[index]!).getByTestId('hours-report-error')
  item.focus()
  fireEvent.click(item)
}

beforeEach(() => vi.clearAllMocks())

describe('HoursList', () => {
  it('a row has the title, the date, the curator, the hours and what they wait for', () => {
    renderWithIntl(page([row('1'), row('2', { confirmed: false, canReport: false })]))
    expect(textOf(rows()[0])).toContain('Акция 1')
    expect(textOf(rows()[0])).toContain('19 декабря · Гульнара С.')
    expect(textOf(rows()[0])).toContain('+2,5 ч')
    expect(textOf(rows()[0])).toContain(ru.volunteer.confirmed)
    expect(textOf(rows()[1])).toContain(ru.volunteer.status.attended)
    expect(within(rows()[1]!).queryByTestId('hours-row-menu')).toBeNull()
  })

  it('an action that can no longer be read still has a name; one without hours has none', () => {
    renderWithIntl(page([row('1', { title: null, hoursLabel: null, curator: null })]))
    expect(textOf(rows()[0])).toContain(t.untitled)
    expect(textOf(rows()[0])).not.toMatch(/\d ч/)
  })

  it('sends what is wrong to the curator; the row then says so and the focus goes to the heading', async () => {
    disputeHours.mockResolvedValue({ ok: true, data: undefined })
    const { rerender } = renderWithIntl(page([row('1')]))
    report()
    write('  Я была три часа  ')
    send()
    await waitFor(() => expect(textOf(screen.getByRole('status'))).toContain(t.sent))
    expect(disputeHours).toHaveBeenCalledExactlyOnceWith({ signupId: '1', message: 'Я была три часа' })

    rerender(inIntl(page([row('1', { canReport: false, reported: true })])))
    await waitFor(() => expect(screen.queryByTestId('dispute-sheet')).toBeNull())
    expect(textOf(rows()[0])).toContain(t.sent)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: t.title })))
  })

  it('asks for 3 to 300 characters before it asks the server', () => {
    renderWithIntl(page([row('1')]))
    report()
    for (const wrong of ['', ' аб ', 'а'.repeat(301)]) {
      write(wrong)
      send()
      expect(field().getAttribute('aria-invalid')).toBe('true')
    }
    write('абв')
    expect(field().getAttribute('aria-invalid')).not.toBe('true')
    expect(disputeHours).not.toHaveBeenCalled()
  })

  it('keeps the words when the sending fails', async () => {
    disputeHours.mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithIntl(page([row('1')]))
    report()
    write('Я была три часа')
    send()
    await waitFor(() => expect(textOf(screen.getByTestId('dispute-sheet'))).toContain(ru.errors.generic))
    expect(field().value).toBe('Я была три часа')
  })

  it('a second report from another tab closes the sheet and reads the rows again', async () => {
    disputeHours.mockResolvedValue({ ok: false, error: { key: 'errors.already_reported' } })
    renderWithIntl(page([row('1')]))
    report()
    write('Ещё раз')
    send()
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByTestId('dispute-sheet')).toBeNull())
    expect(textOf(document.body)).toContain(ru.errors.already_reported)
  })
})

describe('HoursCard', () => {
  const hours = (over: Partial<MyHours> = {}): MyHours => ({
    schoolYear: 0,
    lifetime: 0,
    pending: 0,
    actions: 0,
    certificates: 0,
    ...over,
  })
  const card = () => textOf(screen.getByTestId('card'))
  const show = (over: Partial<MyHours>, hint = true, works = 0) =>
    renderWithIntl(<HoursCard hours={hours(over)} works={works} hint={hint} data-testid="card" />)

  it('counts only confirmed hours; those that wait are a part of the bar', () => {
    show({ schoolYear: 12.5, lifetime: 20, pending: 3, actions: 4, certificates: 2 })
    expect(card()).toContain('12,5 ч волонтёрства')
    expect(card()).toContain('Ждёт подтверждения: 3 ч')
    const bar = screen.getByRole('progressbar')
    expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]).toEqual(['12.5', '15.5'])
    expect(card()).not.toContain(t.empty)
  })

  it('counts the works beside the actions and the certificates', () => {
    show({ actions: 4, certificates: 2 }, true, 3)
    const stats = screen.getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling?.textContent])
    expect(stats).toEqual([
      [ru.profile.actions, '4'],
      [ru.profile.works, '3'],
      [ru.home.certificates, '2'],
    ])
  })

  it('has no bar without waiting hours, and no goal', () => {
    show({ schoolYear: 9, lifetime: 9, actions: 3 })
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(card()).not.toContain(t.empty)
  })

  it('tells a new student how the first hours get here, where it is asked to', () => {
    show({})
    expect(card()).toContain(t.empty)
  })

  it('leaves that to the list on /me', () => {
    show({}, false)
    expect(card()).not.toContain(t.empty)
  })
})
