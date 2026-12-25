// docs/02 §5.4.9 · the skeleton of /me/qr keeps the place of everything below the code. The page stands in the middle of
// the screen, so a missing line would move the card and the title as well.
import { cleanup } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

const words: Record<string, string> = Object.fromEntries(
  Object.entries(ru.volunteer.qr).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
)
const noEvent = { data: null, error: null }
const query = new Proxy({}, { get: (_, key) => () => (key === 'maybeSingle' ? Promise.resolve(noEvent) : query) })
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'ru',
  getTranslations: async () => (key: string) => words[key],
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/me/qr',
  useRouter: () => ({}),
}))
vi.mock('@/features/volunteer/actions', () => ({ rotateParticipantToken: vi.fn() }))
vi.mock('@/lib/auth/viewer', () => ({
  requireOnboarded: async () => ({ id: 'me', role: 'student', displayName: 'Аружан С.', grade: null }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: () => query, rpc: async () => ({ data: 'qadam:p:x', error: null }) }),
}))

const { default: Loading } = await import('@/app/(app)/me/qr/loading')
const { default: Page } = await import('@/app/(app)/me/qr/page')

it('has every line and the button of the page, only without the code and the name', async () => {
  const show = async (part: () => ReturnType<typeof Page>) => {
    const { container } = renderWithIntl(await part())
    const lines = Array.from(container.querySelectorAll('main :is(h1, p, button)'), (el) => el.textContent!.trim())
    cleanup()
    return lines
  }
  const page = await show(Page)
  expect(page).toContain(words.brightness)
  expect(await show(Loading)).toEqual(page.map((line) => (line === 'Аружан С.' ? '' : line)))
})
