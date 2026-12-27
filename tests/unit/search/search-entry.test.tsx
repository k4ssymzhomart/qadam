import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// The ways to /search (docs/01 §4.5, P5-S14): the icon in the bars, and Ctrl or ⌘ and K.
const router = { push: vi.fn() }
let pathname = '/home'
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => pathname,
}))
const { SEARCH_FIELD, SearchButton, SearchShortcut } = await import('@/components/shell/search-entry')

const press = (init: KeyboardEventInit, target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, code: 'KeyK', key: 'k', ...init })
  act(() => void target.dispatchEvent(event))
  return event.defaultPrevented
}
const on = (platform: string) => vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)

beforeEach(() => {
  vi.clearAllMocks()
  pathname = '/home'
  on('Win32')
})
afterEach(() => vi.restoreAllMocks())

describe('the icon', () => {
  it('is a link «Поиск» that names its keys', () => {
    renderWithIntl(<SearchButton />)
    const link = screen.getByRole('link', { name: ru.ui.search })
    expect(link.getAttribute('href')).toBe('/search')
    expect(link.getAttribute('aria-keyshortcuts')).toBe('Control+K Meta+K')
  })
})

describe('Ctrl or ⌘ and K', () => {
  it.each([
    ['Ctrl+K', { ctrlKey: true }],
    ['⌘K', { metaKey: true }],
    ['with Russian letters on the keys', { ctrlKey: true, key: 'л' }],
    ['on a keyboard with its K elsewhere', { ctrlKey: true, code: 'KeyT', key: 'K' }],
  ])('%s opens the search, and the browser keeps out of it', (_, init) => {
    renderWithIntl(<SearchShortcut />)
    expect(press(init)).toBe(true)
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/search')
  })

  it.each([
    ['K alone', {}],
    ['with Shift', { ctrlKey: true, shiftKey: true }],
    ['with Alt', { ctrlKey: true, altKey: true }],
    ['another key', { ctrlKey: true, code: 'KeyJ', key: 'j' }],
  ])('%s does nothing', (_, init) => {
    renderWithIntl(<SearchShortcut />)
    expect(press(init)).toBe(false)
    expect(router.push).not.toHaveBeenCalled()
  })

  it('held down it opens the page once', () => {
    renderWithIntl(<SearchShortcut />)
    press({ ctrlKey: true })
    expect(press({ ctrlKey: true, repeat: true })).toBe(true)
    expect(router.push).toHaveBeenCalledOnce()
  })

  it('on /search it chooses what stands in the field', () => {
    renderWithIntl(
      <>
        <SearchShortcut />
        <input id={SEARCH_FIELD} defaultValue="вода" />
      </>,
    )
    expect(press({ ctrlKey: true })).toBe(true)
    const field = screen.getByRole<HTMLInputElement>('textbox')
    expect(document.activeElement).toBe(field)
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 4])
    expect(router.push).not.toHaveBeenCalled()
  })

  it.each([
    ['an open sheet', <dialog key="d" open />],
    ['a form without the bars', <div key="f" data-focused-page />],
  ])('not over %s: what is typed there would be lost', (_, over) => {
    renderWithIntl(
      <>
        <SearchShortcut />
        {over}
      </>,
    )
    expect(press({ ctrlKey: true })).toBe(false)
    expect(router.push).not.toHaveBeenCalled()
  })

  it('on a Mac Ctrl+K belongs to the line that is being typed, ⌘K does not', () => {
    on('MacIntel')
    renderWithIntl(
      <>
        <SearchShortcut />
        <textarea />
        <input type="radio" />
      </>,
    )
    const line = screen.getByRole('textbox')
    expect(press({ ctrlKey: true }, line)).toBe(false)
    expect(press({ metaKey: true }, line)).toBe(true)
    expect(router.push).toHaveBeenCalledOnce()
    // Nothing is typed into a filter
    expect(press({ ctrlKey: true }, screen.getByRole('radio'))).toBe(true)
  })

  it('leaves with the shell', () => {
    renderWithIntl(<SearchShortcut />).unmount()
    fireEvent.keyDown(document.body, { code: 'KeyK', key: 'k', ctrlKey: true })
    expect(router.push).not.toHaveBeenCalled()
  })
})
