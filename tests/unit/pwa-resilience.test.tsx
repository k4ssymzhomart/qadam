import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { dismissInstall, isDismissed } from '@/components/pwa/install-store'
import { renderWithIntl } from './render'

const setOnline = (value: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value })
  window.dispatchEvent(new Event(value ? 'online' : 'offline'))
}

afterEach(() => {
  setOnline(true)
  vi.restoreAllMocks()
})

describe('OfflineBanner', () => {
  it('keeps its live region mounted and fills it when the network drops', () => {
    renderWithIntl(<OfflineBanner />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    act(() => setOnline(false))
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toContain('Нет сети')
  })
})

describe('install store', () => {
  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(isDismissed()).toBe(false)
    expect(() => dismissInstall()).not.toThrow()
  })
})

describe('LanguageSwitcher while offline', () => {
  it('is disabled and never calls the Server Action', async () => {
    const setLocale = vi.fn()
    vi.doMock('@/features/profile/actions', () => ({ setLocale }))
    const { LanguageSwitcher } = await import('@/components/shell/language-switcher')
    act(() => setOnline(false))
    renderWithIntl(<LanguageSwitcher variant="inline" />)
    const kk = screen.getByTestId('lang-option-kk')
    expect(kk.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(kk)
    expect(setLocale).not.toHaveBeenCalled()
    vi.doUnmock('@/features/profile/actions')
  })
})
