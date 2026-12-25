import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EventCard } from '@/components/volunteer/event-card'
import { OrganiserLine } from '@/components/volunteer/organiser-line'
import { PlacesText } from '@/components/volunteer/places-text'
import type { EventCardInitiative, EventCardViewer } from '@/features/volunteer/types'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { textOf } from './text-of'

const t = ru.volunteer
const initiative = (over: Partial<EventCardInitiative> = {}): EventCardInitiative => ({
  id: 'i-1',
  href: '/volunteer/i-1',
  title: 'Субботник в саду',
  category: 'ecology',
  format: 'offline',
  dateLabel: 'сб, 19 дек., 10:00',
  day: '19',
  month: 'дек.',
  timeLabel: '10:00',
  isToday: false,
  hoursLabel: '1,5',
  capacity: 30,
  taken: 12,
  waitlistEnabled: true,
  organiser: { kind: 'person', name: 'Гульнара С.' },
  gradeMin: null,
  gradeMax: null,
  ...over,
})
type Extra = Omit<Parameters<typeof EventCard>[0], 'initiative' | 'viewer'>
const show = (viewer: EventCardViewer, over: Partial<EventCardInitiative> = {}, extra: Extra = {}) => {
  const onJoin = vi.fn()
  const onConfirmSchool = vi.fn()
  renderWithIntl(
    <EventCard
      initiative={initiative(over)}
      viewer={viewer}
      onJoin={onJoin}
      onConfirmSchool={onConfirmSchool}
      {...extra}
    />,
  )
  return { onJoin, onConfirmSchool, card: screen.getByTestId('initiative-card') }
}

describe('EventCard: the action follows the viewer (docs/02 §5.7.1)', () => {
  it('open: the ink «Записаться» joins, and its name says which action', () => {
    const { onJoin } = show('none')
    const button = screen.getByTestId('volunteer-join-button')
    expect(button.getAttribute('data-variant')).toBe('ink')
    expect(screen.getByRole('button', { name: 'Записаться: Субботник в саду' })).toBe(button)
    fireEvent.click(button)
    expect(onJoin).toHaveBeenCalledTimes(1)
  })

  it('full with a waitlist: the white «В лист ожидания»', () => {
    const { onJoin } = show('none', { taken: 30 })
    expect(screen.queryByTestId('volunteer-join-button')).toBeNull()
    const button = screen.getByTestId('volunteer-waitlist-button')
    expect(button.getAttribute('data-variant')).toBe('white')
    fireEvent.click(button)
    expect(onJoin).toHaveBeenCalledTimes(1)
  })

  it('full without a waitlist: «Мест нет» and no button', () => {
    show('none', { taken: 30, waitlistEnabled: false })
    expect(screen.getByText(t.full)).not.toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('unconfirmed: the button opens «Подтверди школу» and never joins', () => {
    const { onJoin, onConfirmSchool } = show('unconfirmed')
    fireEvent.click(screen.getByRole('button', { name: t.verifyToJoin }))
    expect(onConfirmSchool).toHaveBeenCalledTimes(1)
    expect(onJoin).not.toHaveBeenCalled()
  })

  it.each([
    ['registered', t.status.registered, 'info'],
    ['waitlisted', t.status.waitlisted, 'warning'],
    ['pending', t.status.attended, 'warning'],
    ['confirmed', t.status.confirmed, 'success'],
    ['cancelled', t.initiativeStatus.cancelled, 'danger'],
  ] as const)('%s: a pill and no button', (viewer, label, tone) => {
    show(viewer)
    const pill = screen.getByTestId('volunteer-status-pill')
    expect(textOf(pill)).toContain(label)
    expect(pill.getAttribute('data-tone')).toBe(tone)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('registered: «Мой QR» only on the day of the action', () => {
    show('registered', { isToday: true })
    expect(screen.getByRole('link', { name: t.myQr }).getAttribute('href')).toBe('/me/qr')
  })
  it('registered on another day: no QR link', () => {
    show('registered')
    expect(screen.queryByRole('link', { name: t.myQr })).toBeNull()
  })

  it('waitlisted: the place in line', () => {
    show('waitlisted', {}, { waitlistPosition: 2 })
    expect(textOf(screen.getByTestId('volunteer-wait-position'))).toContain('Место в очереди: 2')
  })

  it.each([
    [9, 11, 'Для 9–11 классов'],
    [9, 9, 'Для 9 класса'],
    [9, null, 'Для 9–12 классов'],
    [null, 8, 'Для 1–8 классов'],
  ])('ineligible: grades %s to %s', (gradeMin, gradeMax, text) => {
    show('ineligible', { gradeMin, gradeMax })
    expect(textOf(screen.getByTestId('volunteer-grade-limit'))).toContain(text)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('closed: «Запись закрыта»', () => {
    show('closed')
    expect(screen.getByText(t.closed)).not.toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('pending: the button is busy, says so and ignores more taps', () => {
    const { onJoin } = show('none', {}, { pending: true })
    const button = screen.getByTestId('volunteer-join-button')
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('button', { name: /Загрузка/ })).toBe(button)
    fireEvent.click(button)
    expect(onJoin).not.toHaveBeenCalled()
  })

  it('`action` replaces the state, also on a closed card', () => {
    show('closed', {}, { action: <a href="/signup">Войти</a> })
    expect(screen.getByRole('link', { name: 'Войти' })).not.toBeNull()
    expect(screen.queryByText(t.closed)).toBeNull()
  })
})

describe('EventCard: structure', () => {
  it('is an article whose title link and button are siblings, never nested', () => {
    const { card } = show('none')
    expect(card.tagName).toBe('ARTICLE')
    expect(card.getAttribute('data-id')).toBe('i-1')
    const link = within(card).getByRole('link', { name: 'Субботник в саду' })
    const button = screen.getByTestId('volunteer-join-button')
    expect(link.getAttribute('href')).toBe('/volunteer/i-1')
    expect(link.closest('h3')).not.toBeNull()
    expect(link.contains(button)).toBe(false)
    expect(button.contains(link)).toBe(false)
    expect(button.closest('a')).toBeNull()
  })

  it('shows format, hours and organiser; an action without hours has no hours tag', () => {
    const { card } = show('none', { format: 'hybrid' })
    expect(textOf(card)).toContain('Гибрид')
    expect(textOf(card)).toContain('+1,5 ч')
    expect(textOf(card)).toContain('Гульнара С.')
  })
  it('without hours', () => {
    const { card } = show('none', { hoursLabel: null })
    expect(textOf(card)).not.toContain('+')
  })

  it('preview: the whole card is inert and has no action', () => {
    const { card } = show('none', {}, { variant: 'preview' })
    expect(card.closest('[inert]')).not.toBeNull()
    expect(screen.queryByTestId('volunteer-join-button')).toBeNull()
  })

  it('compact: one link with the date, the title and the pill', () => {
    const { card } = show('waitlisted', {}, { variant: 'compact', waitlistPosition: 2, as: 'li' })
    expect(card.tagName).toBe('LI')
    const link = within(card).getByRole('link')
    expect(textOf(link)).toContain('19дек.')
    expect(textOf(link)).toContain('Субботник в саду')
    expect(textOf(link)).toContain('Место в очереди: 2')
    // nothing to focus inside a link
    expect(within(link).getByTestId('volunteer-status-pill').hasAttribute('tabindex')).toBe(false)
    expect(within(card).queryByRole('button')).toBeNull()
  })
})

describe('PlacesText', () => {
  const places = (props: Parameters<typeof PlacesText>[0]) => renderWithIntl(<PlacesText {...props} />).container
  it.each([
    [4, '26 из 30 мест', false],
    [3, 'Осталось 3 места', true],
    [1, 'Осталось 1 место', true],
    [0, '30 из 30 мест', true],
    [-2, '32 из 30 мест', true],
  ])('%s left: «%s»', (left, text, few) => {
    const line = places({ capacity: 30, taken: 30 - left }).firstElementChild
    expect(textOf(line)).toContain(text)
    expect(line?.classList.contains('text-warning-ink')).toBe(few)
  })
  it('hurries nobody once the action is over', () => {
    const line = places({ capacity: 30, taken: 29, finished: true }).firstElementChild
    expect(textOf(line)).toContain('29 из 30 мест')
    expect(line?.classList.contains('text-muted')).toBe(true)
  })
  it('says that there is no limit', () => {
    expect(textOf(places({ capacity: null, taken: 5 }))).toContain(t.noLimit)
  })
})

describe('OrganiserLine', () => {
  const line = (organiser: EventCardInitiative['organiser']) =>
    renderWithIntl(<OrganiserLine organiser={organiser} />).container
  it('names the school, an adult or the curator, never the student', () => {
    expect(textOf(line({ kind: 'school', name: 'BINOM School' }))).toContain('Организатор: BINOM School')
    expect(textOf(line({ kind: 'student', curator: 'Гульнара С.' }))).toContain(
      'Предложил ученик · куратор Гульнара С.',
    )
    expect(textOf(line({ kind: 'student', curator: null }))).toContain('Предложил ученик')
    expect(textOf(line({ kind: 'none' }))).toBe('')
  })
})
