// A button of the bot opens a page with ?src=tg&nk=<kind> (prompt P7 §5.10): counted once, then gone from the address.
import { render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EVENTS } from '@/features/analytics/events'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }))
const trackClientEvent = vi.fn(async () => {})
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent }))
const installed = { value: false }
vi.mock('@/components/pwa/install-store', () => ({ isStandalone: () => installed.value }))

const { OpenedFromTelegram } = await import('@/features/telegram/components/opened-from-telegram')

const address = () => window.location.pathname + window.location.search + window.location.hash
const at = (path: string) => window.history.replaceState({ next: 'state' }, '', path)
const settle = () => vi.advanceTimersByTimeAsync(10)

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  installed.value = false
})
afterEach(() => {
  vi.useRealTimers()
  at('/')
})

describe('OpenedFromTelegram', () => {
  it('counts the kind once and takes both parameters away, without a new entry in the history', async () => {
    at('/volunteer/x1?src=tg&nk=signup.confirmed')
    const entries = window.history.length
    const { rerender } = render(<OpenedFromTelegram />)
    await settle()
    expect(trackClientEvent).toHaveBeenCalledExactlyOnceWith(
      'notification_opened',
      { channel: 'telegram', type: 'signup.confirmed' },
      false,
    )
    expect(address()).toBe('/volunteer/x1')
    expect(window.history.length).toBe(entries)
    rerender(<OpenedFromTelegram />)
    await settle()
    expect(trackClientEvent).toHaveBeenCalledTimes(1)
  })

  it('sends what the event takes', () => {
    const sent = { channel: 'telegram', type: 'signup.confirmed' }
    expect(EVENTS.notification_opened.parse(sent)).toEqual(sent)
  })

  it('leaves every other parameter and the place on the page', async () => {
    at('/me/coupon?c=launch&src=tg&nk=coupon.issued&seg=a%20b#card')
    render(<OpenedFromTelegram />)
    await settle()
    expect(address()).toBe('/me/coupon?c=launch&seg=a+b#card')
  })

  it('counts once although React runs effects twice in development', async () => {
    at('/home?src=tg&nk=digest.weekly')
    render(
      <StrictMode>
        <OpenedFromTelegram />
      </StrictMode>,
    )
    await settle()
    expect(trackClientEvent).toHaveBeenCalledTimes(1)
  })

  it('without a kind only the address is cleaned', async () => {
    at('/home?src=tg')
    render(<OpenedFromTelegram />)
    await settle()
    expect(address()).toBe('/home')
    expect(trackClientEvent).not.toHaveBeenCalled()
  })

  it('leaves the `src` of the launch alone', async () => {
    at('/me/coupon?src=poster&nk=x')
    render(<OpenedFromTelegram />)
    await settle()
    expect(address()).toBe('/me/coupon?src=poster&nk=x')
    expect(trackClientEvent).not.toHaveBeenCalled()
  })

  it('says whether the app is installed, and a lost count disturbs nobody', async () => {
    installed.value = true
    trackClientEvent.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    at('/home?src=tg&nk=team.accepted')
    render(<OpenedFromTelegram />)
    await settle()
    expect(trackClientEvent).toHaveBeenCalledWith('notification_opened', expect.anything(), true)
    expect(address()).toBe('/home')
  })
})
