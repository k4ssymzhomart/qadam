import { screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// US-PRIV-07: a link from a letter signs somebody in without one of the screens that clear the device, and it may lead to
// any page. What the last person has left there goes with the first page that knows who is signed in.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
}))
const DANA = { id: 'dana', role: 'student', onboarded: true, deletionRequestedAt: null as string | null }
let viewer: typeof DANA | null | 'unread'
const readViewer = async () => {
  if (viewer === 'unread') throw new Error('no answer')
  return viewer
}
vi.mock('@/lib/auth/viewer', () => ({ getViewer: readViewer, requireViewer: readViewer }))
vi.mock('@/features/analytics/components/activity-ping', () => ({ ActivityPing: () => null }))
vi.mock('@/features/telegram/components/opened-from-telegram', () => ({ OpenedFromTelegram: () => null }))
vi.mock('@/features/privacy/components/deletion-pending-screen', () => ({
  DeletionPendingScreen: () => <p data-testid="deletion-pending" />,
}))
vi.mock('@/components/shell/public-top-bar', () => ({ PublicTopBar: () => null }))
vi.mock('@/components/shell/language-switcher', () => ({ LanguageSwitcher: () => null }))
const { default: SignedInLayout, generateMetadata } = await import('@/app/(app)/layout')
const { PublicShell } = await import('@/components/shell/public-shell')

const QR = 'qadam:qr:v1'
const open = async (page: Promise<ReactNode>) => renderWithIntl((await page) as ReactElement)
const signedIn = () => open(SignedInLayout({ children: <p>Страница</p> } as never))
const showcase = () => open(PublicShell({ children: <p>Страница</p> }))
beforeEach(() => {
  viewer = DANA
  localStorage.clear()
  localStorage.setItem('qadam:owner', 'aru')
  localStorage.setItem(QR, 'x')
})

it.each([
  ['every page behind the sign-in', signedIn],
  ['a public page', showcase],
])('%s clears the device for somebody else', async (_, page) => {
  await page()
  expect(screen.queryByText('Страница')).not.toBeNull()
  expect([localStorage.getItem(QR), localStorage.getItem('qadam:owner')]).toEqual([null, 'dana'])
})
it('so does the screen of an account that waits for its deletion', async () => {
  viewer = { ...DANA, deletionRequestedAt: '2026-12-26T10:00:00+05:00' }
  await signedIn()
  expect(screen.queryByTestId('deletion-pending')).not.toBeNull()
  expect(localStorage.getItem(QR)).toBeNull()
})
it('nobody knows who it is: the page below says so in its own place, and what is kept here stays', async () => {
  viewer = 'unread'
  expect(await generateMetadata()).toEqual({})
  await signedIn()
  expect(screen.queryByText('Страница')).not.toBeNull()
  expect([localStorage.getItem(QR), localStorage.getItem('qadam:owner')]).toEqual(['x', 'aru'])
})
it('a guest on a public page changes nothing', async () => {
  viewer = null
  await showcase()
  expect(localStorage.getItem(QR)).toBe('x')
})
