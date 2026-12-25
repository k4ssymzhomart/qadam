import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ rpc: (name: string, args: unknown) => ({ abortSignal: () => rpc(name, args) }) }),
}))
const { callMark } = await import('@/features/attendance/components/mark-call')

const row = { result: 'marked', signup_id: 's-1', user_id: 'u-1', status: 'attended' }
const ok = { data: [row], error: null, status: 200 }
const lost = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }
const refused = { data: null, error: { code: 'P0001', message: 'too_early' }, status: 400 }

let online = true
beforeEach(() => {
  vi.useFakeTimers()
  rpc.mockReset()
  online = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const args = () => rpc.mock.calls.map(([, sent]) => sent)

describe('callMark (P3 §5.7)', () => {
  it('sends a code, a tick and a walk-in with the parameters of mark_attendance', async () => {
    rpc.mockResolvedValue(ok)
    expect(await callMark('i-1', { token: 'qadam:p:abc' })).toEqual(row)
    await callMark('i-1', { userId: 'u-1', present: false })
    await callMark('i-1', { userId: 'u-1', walkIn: true })
    expect(args()).toEqual([
      { p_initiative_id: 'i-1', p_participant_token: 'qadam:p:abc' },
      { p_initiative_id: 'i-1', p_user_id: 'u-1', p_present: false, p_allow_walk_in: false },
      { p_initiative_id: 'i-1', p_user_id: 'u-1', p_present: true, p_allow_walk_in: true },
    ])
  })

  it('asks once more, a second later, when no answer came', async () => {
    rpc.mockResolvedValueOnce(lost).mockResolvedValueOnce(ok)
    const answer = callMark('i-1', { userId: 'u-1' })
    await vi.advanceTimersByTimeAsync(999)
    expect(rpc).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(await answer).toEqual(row)
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('gives up after the second try', async () => {
    rpc.mockResolvedValueOnce(lost).mockResolvedValueOnce({ ...lost, status: 503 })
    const answer = callMark('i-1', { userId: 'u-1' })
    await vi.runAllTimersAsync()
    expect(await answer).toEqual({ error: 'errors.generic' })
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('does not repeat what the database refused', async () => {
    rpc.mockResolvedValue(refused)
    expect(await callMark('i-1', { userId: 'u-1' })).toEqual({ error: 'errors.too_early' })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('sends nothing offline, neither now nor later', async () => {
    online = false
    expect(await callMark('i-1', { userId: 'u-1' })).toEqual({ error: 'errors.offline' })
    online = true
    await vi.runAllTimersAsync()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('names the lost connection when it went between the tries', async () => {
    rpc.mockResolvedValue(lost)
    const answer = callMark('i-1', { userId: 'u-1' })
    online = false
    await vi.runAllTimersAsync()
    expect(await answer).toEqual({ error: 'errors.offline' })
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
