import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActionBar } from '@/components/shell/action-bar'
import { inIntl, renderWithIntl } from '../render'

afterEach(() => vi.unstubAllGlobals())

/** jsdom measures nothing: `resized()` is what the browser says when the bar has got another size. */
function observeSizes() {
  let tell = () => {}
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        tell = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  return () => act(() => tell())
}
const root = document.documentElement.style
const room = () => root.getPropertyValue('scroll-padding-bottom')

describe('ActionBar', () => {
  // The classes say when it sticks (a width, a height); without a stylesheet the test does
  const bar = (position: 'sticky' | 'static') => <ActionBar primary={<button>Далее</button>} style={{ position }} />

  it('what gets the focus is scrolled clear of it, but only while it sticks (WCAG 2.4.11)', () => {
    const resized = observeSizes()
    const { rerender, unmount } = renderWithIntl(bar('sticky'))
    vi.spyOn(screen.getByTestId('action-bar'), 'offsetHeight', 'get').mockReturnValue(171)
    resized()
    expect(root.getPropertyValue('--actionbar-h')).toBe('171px')
    expect(room()).toBe('calc(max(var(--tabbar-h), var(--actionbar-h, 0px)) + 16px)')

    // The phone is turned: the window is low, the bar is as high as before
    rerender(inIntl(bar('static')))
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(room()).toBe('')

    rerender(inIntl(bar('sticky')))
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(room()).not.toBe('')
    unmount()
    expect(room()).toBe('')
    expect(root.getPropertyValue('--actionbar-h')).toBe('')
  })
})
