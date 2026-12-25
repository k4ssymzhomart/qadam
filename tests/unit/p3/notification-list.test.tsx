// /notifications (P3-S22): what is seen is marked as read, yet keeps its unread look until the next visit.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { notificationHref } from '@/features/notifications/kinds'
import type { NotificationGroup, NotificationRow } from '@/features/notifications/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { textOf } from './text-of'

const params = { value: '' }
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(params.value),
  usePathname: () => '/notifications',
  unstable_rethrow: () => {},
}))
const markNotificationsRead = vi.fn<(input?: unknown) => Promise<ActionResult>>()
vi.mock('@/features/notifications/actions', () => ({ markNotificationsRead }))
const recheckUnread = vi.fn(async () => {})
vi.mock('@/features/notifications/unread', () => ({ recheckUnread }))
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent: vi.fn() }))

const { NotificationList } = await import('@/app/(app)/notifications/notification-list')

const t = ru.notifications
const row = (id: string, over: Partial<NotificationRow> = {}): NotificationRow => ({
  id,
  kind: 'initiative.published',
  art: 'megaphone',
  title: `Заголовок ${id}`,
  body: null,
  timeLabel: '10:00',
  unread: false,
  href: null,
  ...over,
})
const groups = (rows: Partial<Record<NotificationGroup['key'], NotificationRow[]>>) => ({
  groups: (['today', 'yesterday', 'earlier'] as const).flatMap((key) => (rows[key] ? [{ key, rows: rows[key] }] : [])),
  unreadIds: Object.values(rows)
    .flat()
    .filter((r) => r.unread)
    .map((r) => r.id),
})
const a = row('a', { unread: true, href: '/volunteer/x' })
const old = row('old', { unread: true })
const all = groups({ today: [a, row('b')], earlier: [row('c')] })
const unread = groups({ today: [a], earlier: [old] })
const nothing = groups({})

type Props = Parameters<typeof NotificationList>[0]
const page = (props: Partial<Props> = {}) => (
  <ToastProvider>
    <h1>{t.page.title}</h1>
    <NotificationList all={all} unread={unread} {...props} />
    <Toaster />
  </ToastProvider>
)
const show = (props: Partial<Props> = {}) => renderWithIntl(page(props))
const ids = () => screen.queryAllByTestId('notification-item').map((el) => el.dataset.id)

beforeEach(() => {
  vi.clearAllMocks()
  params.value = ''
  markNotificationsRead.mockResolvedValue({ ok: true, data: undefined })
})

describe('NotificationList', () => {
  it('puts the rows under their days, each heading before its list', () => {
    show()
    expect(ids()).toEqual(['a', 'b', 'c'])
    expect(screen.getAllByRole('heading', { level: 2 }).map(textOf)).toEqual([t.page.today, t.page.earlier])
  })

  it('marks the unread rows of the open segment once, asks the bell again and leaves their look alone', async () => {
    const { rerender } = show()
    await waitFor(() => expect(recheckUnread).toHaveBeenCalledTimes(1))
    expect(markNotificationsRead).toHaveBeenCalledExactlyOnceWith({ ids: ['a'] })
    expect(document.querySelectorAll('[data-unread]')).toHaveLength(1)

    params.value = 'seg=unread'
    rerender(inIntl(page()))
    expect(ids()).toEqual(['a', 'old'])
    await waitFor(() => expect(markNotificationsRead).toHaveBeenCalledTimes(2))
    expect(markNotificationsRead).toHaveBeenLastCalledWith({ ids: ['old'] })
  })

  it('stays quiet when that fails', async () => {
    markNotificationsRead.mockRejectedValue(new TypeError('Failed to fetch'))
    show()
    await waitFor(() => expect(markNotificationsRead).toHaveBeenCalled())
    expect(recheckUnread).not.toHaveBeenCalled()
    expect(textOf(screen.getByRole('status'))).toBe('')
    expect(ids()).toHaveLength(3)
  })

  it('keeps the segment in the address, without a new page', () => {
    const replace = vi.spyOn(window.history, 'replaceState')
    show()
    fireEvent.click(screen.getByTestId('notifications-segment-unread'))
    expect(replace).toHaveBeenLastCalledWith(null, '', '?seg=unread')
    fireEvent.click(screen.getByTestId('notifications-segment-all'))
    expect(markNotificationsRead).toHaveBeenCalledTimes(1)
    replace.mockRestore()
  })

  it('«Отметить все прочитанными» marks everything, also what the page does not show', async () => {
    show()
    await waitFor(() => expect(recheckUnread).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByTestId('notifications-mark-all'))
    await waitFor(() => expect(recheckUnread).toHaveBeenCalledTimes(2))
    expect(markNotificationsRead).toHaveBeenLastCalledWith()
    expect(textOf(screen.getByRole('status'))).toContain(t.emptyUnread)
  })

  it('offers nothing to mark when all is read, and says so in «Непрочитанные»', () => {
    params.value = 'seg=unread'
    show({ all: groups({ today: [row('b')] }), unread: nothing })
    expect(screen.queryByTestId('notifications-mark-all')).toBeNull()
    expect(textOf(within(screen.getByTestId('notifications-list')).getByRole('heading'))).toBe(t.emptyUnread)
    expect(markNotificationsRead).not.toHaveBeenCalled()
  })

  it('without a single row there is nothing to choose from (docs/02 §7.33)', () => {
    show({ all: nothing, unread: nothing })
    expect(screen.getByRole('heading', { name: t.empty })).toBeDefined()
    expect(screen.queryByRole('tablist')).toBeNull()
  })
})

describe('notificationHref', () => {
  it('opens pages of the app only', () => {
    expect(notificationHref('/volunteer/x?seg=mine')).toBe('/volunteer/x?seg=mine')
    for (const link of [null, '', '/', '//evil.test/x', 'https://evil.test', '/\\evil.test', 'javascript:alert(1)'])
      expect(notificationHref(link), String(link)).toBeNull()
  })
})
