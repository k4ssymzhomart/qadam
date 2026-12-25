import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePolling } from '@/lib/polling'

let visibility: DocumentVisibilityState = 'visible'
const show = (state: DocumentVisibilityState) => {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('usePolling (docs/03 §12.4)', () => {
  it('calls now, then once per interval, and stops on unmount', async () => {
    const fn = vi.fn()
    const { unmount } = renderHook(() => usePolling(fn, 1000))
    expect(fn).toHaveBeenCalledTimes(1)
    await pass(3000)
    expect(fn).toHaveBeenCalledTimes(4)
    unmount()
    await pass(5000)
    show('hidden')
    show('visible')
    expect(fn).toHaveBeenCalledTimes(4)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('rests in a hidden tab and calls as soon as it is back', async () => {
    const fn = vi.fn()
    renderHook(() => usePolling(fn, 1000))
    await pass(0)
    show('hidden')
    await pass(10_000)
    expect(fn).toHaveBeenCalledTimes(1)
    show('visible')
    expect(fn).toHaveBeenCalledTimes(2)
    await pass(1000)
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('does not begin in a hidden tab', async () => {
    visibility = 'hidden'
    const fn = vi.fn()
    renderHook(() => usePolling(fn, 1000))
    await pass(3000)
    expect(fn).not.toHaveBeenCalled()
  })

  it('goes on in a hidden tab when asked to', async () => {
    const fn = vi.fn()
    renderHook(() => usePolling(fn, 1000, { pauseWhenHidden: false }))
    show('hidden')
    await pass(2000)
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('waits for a slow answer instead of asking again', async () => {
    let answer = () => {}
    const fn = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)))
    const { result } = renderHook(() => usePolling(fn, 1000))
    await pass(5000)
    result.current()
    expect(fn).toHaveBeenCalledTimes(1)
    answer()
    await pass(1000)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('tries again after a failure', async () => {
    const fn = vi.fn(() => Promise.reject(new Error('offline')))
    renderHook(() => usePolling(fn, 1000))
    await pass(1000)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('refreshes out of turn and starts the interval anew', async () => {
    const fn = vi.fn()
    const { result } = renderHook(() => usePolling(fn, 1000))
    await pass(900)
    await act(async () => result.current())
    expect(fn).toHaveBeenCalledTimes(2)
    await pass(900)
    expect(fn).toHaveBeenCalledTimes(2)
    await pass(100)
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('stops for null, takes a new interval, and always calls the newest function', async () => {
    const [first, second] = [vi.fn(), vi.fn()]
    const { rerender, result } = renderHook(({ fn, ms }) => usePolling(fn, ms), {
      initialProps: { fn: first, ms: 1000 as number | null },
    })
    rerender({ fn: second, ms: 1000 })
    await pass(1000)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
    rerender({ fn: second, ms: null })
    await pass(5000)
    result.current()
    expect(second).toHaveBeenCalledTimes(1)
    rerender({ fn: second, ms: 200 })
    await pass(400)
    expect(second).toHaveBeenCalledTimes(4)
  })
})
