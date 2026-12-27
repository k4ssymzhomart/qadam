import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CLAIM_RETRIES,
  CLAIM_RETRY_FROM_MS,
  CLAIM_RETRY_TO_MS,
  SLOW_NETWORK_AFTER_MS,
  START_POLL_MS,
} from '@/features/launch/config'
import type { ClaimResult, CouponStateName } from '@/features/launch/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// «Готовим купон…» (P6-S9, docs/04 §3.7, §3.8): the page asks for the coupon by itself, once, and never while it is shown to a robot.
const claim = vi.fn<(slug: string) => Promise<ClaimResult>>()
const refresh = vi.fn()
vi.mock('@/features/launch/go-actions', () => ({ claimNow: claim }))
vi.mock('@/features/auth/actions', () => ({ signOut: vi.fn() }))
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => ({ refresh }) }))
/** What the database says about the start, and what it was asked */
const start = vi.fn<(...asked: string[]) => Promise<{ data: { registration_starts_at: string | null } | null }>>()
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => ({ maybeSingle: () => start(table, columns, column, value) }),
      }),
    }),
  }),
}))
const { ClaimNow } = await import('@/features/launch/components/claim-now')

const { go, coupon } = ru.launch
const NOW = '2026-12-28T06:00:00.000Z' // 11:00 in Almaty
const inSeconds = (s: number) => new Date(Date.parse(NOW) + s * 1000).toISOString()
const values = { slug: 'binom', school: 'BINOM', max: 300, time: '11:05', email: null }
const refused = (state: CouponStateName): ClaimResult => ({ retry: false, state, values })
const pending = () => new Promise<ClaimResult>(() => {})

const ui = (opensAt: string | null, serverNow = NOW) => (
  <ClaimNow slug="binom" serverNow={serverNow} opensAt={opensAt} values={values} account={<p>account</p>} />
)
const open = (opensAt: string | null = null) => renderWithIntl(ui(opensAt))
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const claiming = () => screen.getByTestId('go-claiming')

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse(NOW) })
  vi.clearAllMocks()
  vi.stubGlobal('scrollTo', () => {})
  claim.mockImplementation(pending)
  start.mockResolvedValue({ data: null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('while the campaign gives coupons', () => {
  it('asks by itself, once, for this campaign', async () => {
    open()
    expect(claim).not.toHaveBeenCalled() // the page alone asks for nothing: its form does, once the scripts are there
    await pass(0)
    await pass(8_000)
    expect(claim).toHaveBeenCalledTimes(1)
    expect(claim.mock.calls[0]![0]).toBe('binom')
    expect(textOf(claiming())).toContain(go.claiming)
    expect(textOf(claiming())).toContain('account')
  })

  it('a tap on the button beside it is no second question', async () => {
    open()
    await pass(0)
    fireEvent.click(screen.getByRole('button', { name: ru.launch.profile.submit, hidden: true }))
    await pass(0)
    expect(claim).toHaveBeenCalledTimes(1)
  })

  it('ten seconds without an answer get a word', async () => {
    open()
    await pass(SLOW_NETWORK_AFTER_MS - 1)
    expect(textOf(claiming())).not.toContain(go.slow)
    await pass(1)
    expect(textOf(claiming())).toContain(go.slow)
  })

  it.each([
    ['a busy server', () => claim.mockResolvedValue({ retry: true })],
    ['a broken connection', () => claim.mockRejectedValue(new TypeError('Failed to fetch'))],
  ])('%s: three more times with a pause, then a button; the button begins anew', async (_, given) => {
    given()
    open()
    await pass(0)
    expect(textOf(claiming())).toContain(go.busy)
    await pass(CLAIM_RETRY_FROM_MS - 1)
    expect(claim).toHaveBeenCalledTimes(1)
    for (let n = 0; n < CLAIM_RETRIES + 3; n++) await pass(CLAIM_RETRY_TO_MS)
    expect(claim).toHaveBeenCalledTimes(1 + CLAIM_RETRIES)
    expect(claiming().dataset.phase).toBe('failed')
    expect(textOf(claiming())).toContain(go.claimFailed)
    claim.mockImplementation(pending)
    fireEvent.click(screen.getByRole('button', { name: ru.ui.retry }))
    await pass(0)
    expect(claim).toHaveBeenCalledTimes(2 + CLAIM_RETRIES)
    expect(claiming().dataset.phase).toBe('asking')
  })

  it.each<[CouponStateName, string]>([
    ['not_eligible', coupon.notEligibleTitle.replace('{school}', 'BINOM')],
    ['out_of_stock', go.outOfStockTitle],
    ['issuing_ended', go.endedTitle],
    ['confirm', coupon.confirmTitle],
  ])('%s: said in the place of the form, read first, with the account below', async (state, title) => {
    claim.mockResolvedValue(refused(state))
    open()
    await pass(0)
    expect(textOf(screen.getByRole('heading', { level: 1 }))).toBe(title)
    expect(screen.queryByTestId('go-claiming')).toBeNull()
    expect(document.activeElement?.contains(screen.getByTestId('coupon-state'))).toBe(true)
    expect(screen.getByText('account')).toBeTruthy()
    await pass(60_000)
    expect(claim).toHaveBeenCalledTimes(1)
  })

  it.each<CouponStateName>(['duplicate', 'blocked'])('%s has its own «Выйти»: one is enough', async (state) => {
    claim.mockResolvedValue(refused(state))
    open()
    await pass(0)
    expect(screen.getByRole('button', { name: ru.settings.signOut })).toBeTruthy()
    expect(screen.queryByText('account')).toBeNull()
  })
})

describe('before it begins', () => {
  it('counts down by the clock of the server and asks after the start, not in its first second', async () => {
    vi.setSystemTime(Date.parse(NOW) + 3 * 3_600_000) // the phone is three hours fast
    renderWithIntl(ui(inSeconds(310), inSeconds(1)))
    expect(textOf(screen.getByRole('timer'))).toBe(go.opensIn.replace('{left}', '05:09'))
    expect(textOf(claiming())).toContain(go.notStartedTitle.replace('{time}', '11:05'))
    await pass(308_000)
    expect(claiming().dataset.phase).toBe('countdown')
    expect(claim).not.toHaveBeenCalled()
    await pass(1_000 + CLAIM_RETRY_FROM_MS - 1)
    expect(claiming().dataset.phase).toBe('asking')
    expect(claim).not.toHaveBeenCalled()
    await pass(CLAIM_RETRY_TO_MS)
    expect(claim).toHaveBeenCalledTimes(1)
  })

  it('the start is moved to an earlier hour: a phone that waits asks for it, and the page is read again', async () => {
    start.mockResolvedValue({ data: { registration_starts_at: '2026-12-28T07:00:00+00:00' } })
    const { rerender } = open(inSeconds(3_600))
    await pass(START_POLL_MS * 3)
    expect(start.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(start).toHaveBeenLastCalledWith('campaigns', 'registration_starts_at', 'slug', 'binom')
    expect(refresh).not.toHaveBeenCalled() // the same hour, written another way
    start.mockResolvedValue({ data: { registration_starts_at: inSeconds(60) } })
    await pass(START_POLL_MS)
    expect(refresh).toHaveBeenCalledTimes(1)
    start.mockClear()
    rerender(inIntl(ui(inSeconds(60), inSeconds(61))))
    await pass(CLAIM_RETRY_TO_MS)
    expect(claim).toHaveBeenCalledTimes(1)
    await pass(START_POLL_MS * 2)
    expect(start).not.toHaveBeenCalled() // it has begun: nothing to wait for
  })

  it('the start was moved meanwhile: the page is read again, and counts to the new one', async () => {
    claim.mockResolvedValue(refused('not_started'))
    const { rerender } = open()
    await pass(0)
    expect(claiming().dataset.phase).toBe('countdown')
    await pass(CLAIM_RETRY_TO_MS)
    expect(refresh).toHaveBeenCalledTimes(1)
    rerender(inIntl(ui(inSeconds(90), inSeconds(3))))
    expect(textOf(screen.getByRole('timer'))).toMatch(/01:2\d|01:30/)
    claim.mockImplementation(pending)
    await pass(90_000 + CLAIM_RETRY_TO_MS)
    expect(claim).toHaveBeenCalledTimes(2)
  })
})
