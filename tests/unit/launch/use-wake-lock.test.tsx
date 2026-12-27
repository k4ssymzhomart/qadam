import { act, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWakeLock } from '@/lib/use-wake-lock'

class Sentinel {
  released = false
  release = vi.fn(async () => {
    this.released = true
  })
}

let visibility: DocumentVisibilityState = 'visible'
let locks: Sentinel[] = []
const request = vi.fn()
const settle = () => act(async () => {})
/** The browser itself takes the lock from a page that nobody sees */
const show = (state: DocumentVisibilityState) =>
  act(async () => {
    visibility = state
    if (state === 'hidden') locks.forEach((lock) => (lock.released = true))
    document.dispatchEvent(new Event('visibilitychange'))
  })
const held = () => locks.filter((lock) => !lock.released).length

beforeEach(() => {
  visibility = 'visible'
  locks = []
  request.mockReset().mockImplementation(async () => {
    const lock = new Sentinel()
    locks.push(lock)
    return lock
  })
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'wakeLock')
})

describe('useWakeLock (docs/04 §5.10)', () => {
  it('holds one lock while it is wanted and gives it back', async () => {
    const { rerender, unmount } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: false } })
    await settle()
    expect(request).not.toHaveBeenCalled()

    rerender({ on: true })
    await settle()
    expect(request).toHaveBeenCalledExactlyOnceWith('screen')
    expect(held()).toBe(1)
    fireEvent.click(document.body)
    await settle()
    expect(request).toHaveBeenCalledTimes(1)

    rerender({ on: false })
    await settle()
    expect(held()).toBe(0)

    rerender({ on: true })
    await settle()
    expect(held()).toBe(1)
    unmount()
    expect(held()).toBe(0)
  })

  it('asks again when the page comes back, and not while it is hidden', async () => {
    renderHook(() => useWakeLock(true))
    await settle()
    await show('hidden')
    expect(held()).toBe(0)
    expect(request).toHaveBeenCalledTimes(1)
    await show('visible')
    expect(request).toHaveBeenCalledTimes(2)
    expect(held()).toBe(1)
  })

  it('tries again with the next touch where the browser wants one first', async () => {
    request.mockRejectedValueOnce(new DOMException('no gesture', 'NotAllowedError'))
    renderHook(() => useWakeLock(true))
    await settle()
    expect(held()).toBe(0)
    fireEvent.touchEnd(document.body)
    await settle()
    expect(held()).toBe(1)
  })

  it('does not keep a lock that comes after the page has gone', async () => {
    let answer: (lock: Sentinel) => void = () => {}
    request.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    const { unmount } = renderHook(() => useWakeLock(true))
    unmount()
    const late = new Sentinel()
    await act(async () => answer(late))
    expect(late.release).toHaveBeenCalledTimes(1)
  })

  it('does nothing on a phone that cannot', async () => {
    Reflect.deleteProperty(navigator, 'wakeLock')
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
    fireEvent.click(document.body)
    await settle()
  })
})
