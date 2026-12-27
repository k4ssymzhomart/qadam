import { act, fireEvent, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PrivacySection } from '@/features/privacy/components/privacy-section'
import { renderWithIntl } from '../render'

// «Как меня видит комиссия» and «Кто смотрел мой профиль» open on /me. Closing them leads back to the settings, where the
// keyboard goes on at the row (docs/02 §9).
vi.mock('next/link', () => ({
  default: ({ prefetch, ...props }: ComponentProps<'a'> & { prefetch?: unknown }) => (
    <a {...props} data-prefetch={String(prefetch)} />
  ),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/features/privacy/actions', () => ({}))

const at = (key: string | null) =>
  Object.assign(window, { navigation: key === null ? undefined : { currentEntry: { key } } })
const settings = () =>
  renderWithIntl(
    <PrivacySection
      displayName="Аружан С."
      signature="name"
      pseudonym="qadam-ab12c"
      grade={10}
      committeeVisible
      consentDate={null}
    />,
  )
const row = (id: string) => screen.getByTestId(id).closest('a') ?? screen.getByTestId(id).querySelector('a')!
const tap = (id: string) =>
  act(async () => {
    row(id).addEventListener('click', (event) => event.preventDefault()) // jsdom has no pages to go to
    fireEvent.click(row(id))
  })

afterEach(() => void at(null))

describe('back from a sheet of /me', () => {
  it.each(['settings-committee-preview', 'settings-profile-views'])(
    'the focus is on the row again (%s)',
    async (id) => {
      at('a')
      const before = settings()
      await tap(id)
      before.unmount()
      settings()
      expect(document.activeElement).toBe(row(id))
    },
  )

  it('only there: another visit of the settings begins at the top, and so does the one after the next', async () => {
    at('a')
    const before = settings()
    await tap('settings-profile-views')
    before.unmount()
    at('b')
    const other = settings()
    expect(document.activeElement).toBe(document.body)
    other.unmount()
    at('a')
    settings()
    expect(document.activeElement).toBe(document.body)
  })

  it('a browser without the Navigation API stays as it was', async () => {
    const before = settings()
    await tap('settings-profile-views')
    before.unmount()
    settings()
    expect(document.activeElement).toBe(document.body)
  })
})
