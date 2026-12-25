import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NotificationRow } from '@/features/notifications/types'
import { renderWithIntl } from '../render'
import { textOf } from './text-of'

const trackClientEvent = vi.fn()
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent }))
const { NotificationItem } = await import('@/components/notifications/notification-item')

const item = (over: Partial<NotificationRow> = {}): NotificationRow => ({
  id: 'n-1',
  kind: 'signup_registered',
  art: 'megaphone',
  title: 'Ты в списке: «Субботник»',
  body: 'сб, 19 дек., 10:00',
  timeLabel: '10:02',
  unread: true,
  href: '/volunteer/i-1',
  ...over,
})
const row = () => screen.getByTestId('notification-item')

beforeEach(() => trackClientEvent.mockReset())

describe('NotificationItem (docs/02 §5.7.12)', () => {
  it('unread: a violet dot for the eye and a word for the ear', () => {
    renderWithIntl(<NotificationItem item={item()} />)
    expect([row().tagName, row().dataset.id, row().dataset.unread]).toEqual(['LI', 'n-1', 'true'])
    expect(row().querySelector('[data-unread-dot]')?.getAttribute('aria-hidden')).toBe('true')
    const link = screen.getByRole('link', { name: /^Новое: Ты в списке: «Субботник»/ })
    expect(link.getAttribute('href')).toBe('/volunteer/i-1')
    expect(textOf(link)).toContain('10:02')
    expect(row().querySelector('img')?.getAttribute('alt')).toBe('')
  })

  it('read: neither of them', () => {
    renderWithIntl(<NotificationItem item={item({ unread: false })} />)
    expect(row().dataset.unread).toBeUndefined()
    expect(row().querySelector('[data-unread-dot]')).toBeNull()
    expect(textOf(row())).not.toContain('Новое:')
  })

  it('without a place to go it is only text', () => {
    renderWithIntl(<NotificationItem item={item({ href: null, body: null })} as="div" />)
    expect(row().tagName).toBe('DIV')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('counts the opening by kind, without words, id or address', () => {
    renderWithIntl(<NotificationItem item={item()} />)
    const link = screen.getByRole('link')
    link.addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(link)
    expect(trackClientEvent).toHaveBeenCalledExactlyOnceWith(
      'notification_opened',
      { channel: 'in_app', type: 'signup_registered' },
      false,
    )
  })
})
