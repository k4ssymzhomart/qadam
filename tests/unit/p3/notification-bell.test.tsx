// The bell of the shell (P3-S22): one count for both bells, asked again on focus, on every page and every 30 s.
import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

const route = { pathname: '/home' }
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }))

const db = { session: true, count: 0 as number | null, error: null as object | null, asked: 0 }
let answer: (() => void) | null = null
let slow = false
const isNull = vi.fn<(column: string, value: null) => Promise<{ count: number | null; error: object | null }>>()
const countUnread = async () => {
  db.asked++
  if (slow) await new Promise<void>((done) => (answer = done))
  return { count: db.count, error: db.error }
}
isNull.mockImplementation(countUnread)
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: db.session ? {} : null } }) },
    from: () => ({ select: () => ({ is: isNull }) }),
  }),
}))

const { NotificationBell, UnreadWatch } = await import('@/components/shell/notification-bell')
const { checkUnread, recheckUnread } = await import('@/features/notifications/unread')

const shell = () => (
  <>
    <UnreadWatch />
    <NotificationBell />
    <NotificationBell />
  </>
)
const settle = () => act(() => vi.advanceTimersByTimeAsync(20))
const dots = () => screen.queryAllByTestId('notification-bell-dot').length
const online = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value)

beforeEach(async () => {
  vi.useFakeTimers()
  Object.assign(db, { session: true, count: 0, error: null })
  slow = false
  await checkUnread() // the count is shared by the whole page, so by the tests of this file too
  db.asked = 0
  route.pathname = '/home'
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('NotificationBell', () => {
  it('shows the dot and says so on both bells, after one question', async () => {
    db.count = 3
    renderWithIntl(shell())
    expect(screen.getAllByRole('link', { name: ru.ui.notifications })).toHaveLength(2)
    await settle()
    expect(dots()).toBe(2)
    const [bell] = screen.getAllByRole('link', { name: ru.ui.notificationsNew })
    expect(bell!.getAttribute('href')).toBe('/notifications')
    expect(isNull).toHaveBeenCalledWith('read_at', null)
    expect(db.asked).toBe(1)
  })

  it('asks again on focus, on another page and after 30 s', async () => {
    const { rerender } = renderWithIntl(shell())
    await settle()
    db.count = 1
    fireEvent.focus(window)
    await settle()
    expect([db.asked, dots()]).toEqual([2, 2])

    db.count = 0
    route.pathname = '/me'
    rerender(inIntl(shell()))
    await settle()
    expect([db.asked, dots()]).toEqual([3, 0])

    db.count = 1
    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect([db.asked, dots()]).toEqual([4, 2])
  })

  it('asks nobody offline or without a session, and keeps the last answer when a question fails', async () => {
    db.count = 2
    renderWithIntl(shell())
    await settle()
    db.count = 0
    const line = online(false)
    fireEvent.focus(window)
    await settle()
    expect([db.asked, dots()]).toEqual([1, 2])

    line.mockReturnValue(true)
    db.session = false
    fireEvent.focus(window)
    await settle()
    expect([db.asked, dots()]).toEqual([1, 2])

    Object.assign(db, { session: true, count: null, error: { code: 'x' } })
    fireEvent.focus(window)
    await settle()
    expect([db.asked, dots()]).toEqual([2, 2])

    isNull.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(checkUnread()).resolves.toBeUndefined()
    expect(dots()).toBe(2)
  })

  it('counts anew after rows were read, though an older question is still on its way', async () => {
    db.count = 1
    renderWithIntl(shell())
    await settle()
    slow = true
    const early = checkUnread()
    await settle()
    const late = recheckUnread()
    answer!() // still one unread
    await settle()
    expect(dots()).toBe(2)
    db.count = 0
    answer!()
    await act(async () => void (await Promise.all([early, late])))
    expect(dots()).toBe(0)
  })

  it('keeps to its prop in the gallery', async () => {
    renderWithIntl(<NotificationBell unread />)
    await settle()
    expect(dots()).toBe(1)
    expect(db.asked).toBe(0)
  })
})
