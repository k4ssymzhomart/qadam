import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithIntl } from './render'

// A failed setLocale (network drop mid-request) must not replace the page with the error screen.
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ refresh: () => {} }),
  unstable_rethrow: () => {},
}))
vi.mock('@/features/profile/actions', () => ({ setLocale: () => Promise.reject(new TypeError('Failed to fetch')) }))

const { LanguageSwitcher } = await import('@/components/shell/language-switcher')

describe('LanguageSwitcher when the action fails', () => {
  it('keeps the page and stays usable', async () => {
    renderWithIntl(<LanguageSwitcher variant="inline" />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('lang-option-en'))
    })
    expect(screen.getByTestId('lang-option-en')).toBeTruthy()
  })
})
