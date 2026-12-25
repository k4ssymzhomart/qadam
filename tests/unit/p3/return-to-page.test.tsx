import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { refresh: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
const { RefreshOnReturn } = await import('@/features/volunteer/components/refresh-on-return')
const { useKeepPlace } = await import('@/features/volunteer/components/use-keep-place')

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('RefreshOnReturn', () => {
  const comeBack = (state: 'visible' | 'hidden' = 'visible') => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
    document.dispatchEvent(new Event('visibilitychange'))
  }

  it('asks for the page again after a minute, and at most once a minute', () => {
    vi.useFakeTimers()
    render(<RefreshOnReturn />)
    vi.advanceTimersByTime(59_000)
    comeBack()
    expect(router.refresh).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1_000)
    comeBack('hidden')
    expect(router.refresh).not.toHaveBeenCalled()
    comeBack()
    comeBack()
    window.dispatchEvent(new Event('pageshow'))
    expect(router.refresh).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(60_000)
    comeBack()
    expect(router.refresh).toHaveBeenCalledTimes(2)
  })

  it('leaves the page alone offline and after it has gone', () => {
    vi.useFakeTimers()
    const { unmount } = render(<RefreshOnReturn />)
    vi.advanceTimersByTime(60_000)
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    comeBack()
    online.mockReturnValue(true)
    unmount()
    comeBack()
    expect(router.refresh).not.toHaveBeenCalled()
  })
})

describe('useKeepPlace', () => {
  const Feed = ({ address }: { address: string }) => {
    useKeepPlace(address)
    return null
  }
  let y = 0
  const scrollTo = vi.fn()
  const scroll = (to: number) => {
    y = to
    window.dispatchEvent(new Event('scroll'))
  }
  /** The feed at 1500, then an action in its place */
  const openAction = (address = '/volunteer?n=60') => {
    const { unmount } = render(<Feed address={address} />)
    scroll(1500)
    unmount()
    y = 0
    window.history.pushState(null, '', '/volunteer/i-1')
  }
  const pop = (to: string) => {
    window.history.replaceState(null, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  beforeEach(() => {
    y = 0
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y)
    vi.stubGlobal('scrollTo', scrollTo)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('Back from an action finds the same place in the same list', () => {
    openAction()
    pop('/volunteer?n=60')
    render(<Feed address="/volunteer?n=60" />)
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 1500)
  })

  it('a tap on the tab starts at the top, also after Back to another page', () => {
    openAction()
    pop('/volunteer/i-1')
    window.history.pushState(null, '', '/volunteer?n=60')
    render(<Feed address="/volunteer?n=60" />)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('another list starts at the top as well', () => {
    openAction()
    pop('/volunteer')
    render(<Feed address="/volunteer" />)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('leaves the place alone when the browser has already restored it', () => {
    openAction()
    pop('/volunteer?n=60')
    y = 1500
    render(<Feed address="/volunteer?n=60" />)
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
