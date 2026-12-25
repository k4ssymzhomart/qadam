import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { renderWithIntl } from '../render'

// «Выйти» stays busy until the browser has left the page. A load that was stopped leaves it there, so it is tried again.
const assign = vi.fn()
vi.mock('next/navigation', () => ({ unstable_rethrow: () => {} }))
vi.mock('@/features/auth/actions', () => ({ signOut: async () => ({ ok: true }), signOutEverywhere: vi.fn() }))
vi.mock('@/components/pwa/offline-storage', () => ({ clearOfflineCaches: () => {} }))
const { SignOutRow } = await import('@/features/auth/components/sign-out-rows')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.stubGlobal('location', Object.assign(new URL('http://localhost/me/settings'), { assign }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('opens the next page again when it has not come', async () => {
  renderWithIntl(<SignOutRow />)
  const row = screen.getByTestId('settings-sign-out')
  const busy = () => row.getAttribute('aria-busy') === 'true'
  await act(async () => void fireEvent.click(row.querySelector('button')!))
  expect(assign).toHaveBeenCalledExactlyOnceWith('/')
  expect(busy()).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(19_000))
  expect(assign).toHaveBeenCalledTimes(1) // a slow page is still on its way
  await act(() => vi.advanceTimersByTimeAsync(2_000))
  expect(assign.mock.calls).toEqual([['/'], ['/']])
  expect(busy()).toBe(true) // the answer of the action must not reach the page: Safari may have only half of it
})
