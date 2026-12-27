import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveCampaign, useLive, useReadAgain } from '@/features/launch/components/admin/live-campaign'
import { ADMIN_POLL_MS, STALE_AFTER_MS } from '@/features/launch/config'
import type { LiveStats } from '@/features/launch/types'
import { inIntl, renderWithIntl } from '../render'
import { live, NOW } from './admin-samples'

const fake = vi.hoisted(() => ({ rpc: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
}))
const router = { refresh: fake.refresh }
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    rpc: (name: string, args: object) => ({ abortSignal: (signal: AbortSignal) => fake.rpc(name, args, signal) }),
  }),
}))

/** The database looks at its own clock: a later answer is a newer one */
let seconds = 0
const at = (over: Partial<LiveStats> = {}): LiveStats =>
  live({ server_time: new Date(Date.parse(NOW) + ++seconds * 1000).toISOString(), ...over })
const answers = (stats: LiveStats | null) => fake.rpc.mockImplementation(async () => ({ data: stats }))
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

function Page() {
  const { stats, stale } = useLive()
  return (
    <button data-testid="page" onClick={useReadAgain()}>
      {`${stats ? stats.issued : 'none'}${stale ? ' stale' : ''}`}
    </button>
  )
}
const page = () => screen.getByTestId('page').textContent
const open = (first: LiveStats | null = live()) =>
  renderWithIntl(
    <LiveCampaign campaignId="c-1" first={first}>
      <Page />
    </LiveCampaign>,
  )
let visibility: DocumentVisibilityState
const setVisible = (visible: boolean) =>
  act(async () => {
    visibility = visible ? 'visible' : 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
  })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) })
  seconds = 0
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  fake.rpc.mockReset()
  fake.refresh.mockReset()
  answers(live())
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the numbers of a campaign (P6-S5)', () => {
  it('shows what the server knew, asks at once and then every five seconds', async () => {
    open()
    expect(page()).toBe('132')
    await pass(0)
    expect(fake.rpc).toHaveBeenCalledTimes(1)
    expect(fake.rpc.mock.calls[0]!.slice(0, 2)).toEqual(['campaign_live_stats', { p_campaign_id: 'c-1' }])
    answers(at({ issued: 140 }))
    await pass(ADMIN_POLL_MS - 1)
    expect(page()).toBe('132')
    await pass(1)
    expect(page()).toBe('140')
    expect(fake.rpc).toHaveBeenCalledTimes(2)
  })

  it('does not go back to older numbers of a page that was read slowly', async () => {
    answers(at({ issued: 150 }))
    const view = open()
    await pass(0)
    expect(page()).toBe('150')
    view.rerender(
      inIntl(
        <LiveCampaign campaignId="c-1" first={live({ issued: 149 })}>
          <Page />
        </LiveCampaign>,
      ),
    )
    expect(page()).toBe('150')
  })

  it.each<[string, Partial<LiveStats>]>([
    ['a switch', { status: 'closed', state: 'stopped' }],
    ['the pause', { state: 'paused', issuance_paused: true }],
    ['a pause before the start', { issuance_paused: true }],
    ['another coordinator', { coordinators: 6 }],
    ['the mode', { mode: 'live' }],
    ['a coupon', { issued: 133 }],
    ['a redemption', { redeemed: 91 }],
    ['a void', { active: 41 }],
    ['a scan that was refused', { per_coordinator: [{ ...live().per_coordinator[0]!, last_scan_at: NOW }] }],
  ])('%s: the rest of the page is read again', async (_, change) => {
    open()
    await pass(0)
    expect(fake.refresh).not.toHaveBeenCalled()
    answers(at(change))
    await pass(ADMIN_POLL_MS)
    expect(fake.refresh).toHaveBeenCalledTimes(1)
  })

  it('what only the numbers show does not read it again', async () => {
    open()
    answers(at({ scans_5m: 30, new_accounts: 121, scan_ms_p50: 200 }))
    await pass(ADMIN_POLL_MS)
    expect(fake.refresh).not.toHaveBeenCalled()
  })
})

describe('without a network', () => {
  it('the numbers stay, and after ten seconds the page says that they are old', async () => {
    open()
    await pass(0)
    fake.rpc.mockRejectedValue(new TypeError('Failed to fetch'))
    await pass(STALE_AFTER_MS - 1)
    expect(page()).toBe('132')
    await pass(1)
    expect(page()).toBe('132 stale')
    answers(at({ issued: 132 }))
    await pass(ADMIN_POLL_MS)
    expect(page()).toBe('132')
  })

  it('the browser says that it is back: asked at once', async () => {
    fake.rpc.mockRejectedValue(new TypeError('Failed to fetch'))
    open()
    await pass(STALE_AFTER_MS)
    expect(page()).toBe('132 stale')
    answers(at())
    await act(async () => void window.dispatchEvent(new Event('online')))
    await pass(0)
    expect(page()).toBe('132')
  })

  it('an answer that never comes is not the last question', async () => {
    fake.rpc.mockImplementation(() => new Promise(() => {}))
    open()
    await pass(7_999)
    const signal = fake.rpc.mock.calls[0]![2] as AbortSignal
    expect(signal.aborted).toBe(false)
    await pass(1)
    expect(signal.aborted).toBe(true)
    answers(at({ issued: 133 }))
    await pass(ADMIN_POLL_MS)
    expect(page()).toBe('133')
  })

  it('an answer without numbers counts as none: somebody has signed out, or may no longer run it', async () => {
    answers(null)
    open()
    await pass(STALE_AFTER_MS)
    expect(page()).toBe('132 stale')
    expect(fake.refresh).not.toHaveBeenCalled()
  })

  it('the page is not read again from an old one: a refresh that fails would leave it', async () => {
    open()
    await pass(0)
    screen.getByTestId('page').click()
    expect(fake.refresh).toHaveBeenCalledTimes(1)
    fake.rpc.mockRejectedValue(new TypeError('Failed to fetch'))
    await pass(STALE_AFTER_MS)
    screen.getByTestId('page').click()
    expect(fake.refresh).toHaveBeenCalledTimes(1)
  })
})

describe('in the background', () => {
  it('nothing is asked and nothing is called old; back in front it asks at once', async () => {
    open()
    await pass(0)
    await setVisible(false)
    await pass(60_000)
    expect(fake.rpc).toHaveBeenCalledTimes(1)
    expect(page()).toBe('132')
    answers(at({ issued: 170 }))
    await setVisible(true)
    await pass(0)
    expect(page()).toBe('170')
  })

  it('a question on its way is given up, and so it is when the page is left', async () => {
    fake.rpc.mockImplementation(() => new Promise(() => {}))
    const view = open()
    await pass(100)
    const first = fake.rpc.mock.calls[0]![2] as AbortSignal
    await setVisible(false)
    expect(first.aborted).toBe(true)
    await setVisible(true)
    await pass(0)
    const second = fake.rpc.mock.calls[1]![2] as AbortSignal
    expect(second.aborted).toBe(false)
    view.unmount()
    expect(second.aborted).toBe(true)
  })
})
