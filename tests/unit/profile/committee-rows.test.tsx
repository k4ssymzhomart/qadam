import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hasCommittee, meSheetHref } from '@/features/profile/me-sheets'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

// The two sheets of /me about committees (P5-S19, §6.2.11) [ROLE4, N9]: they open under the finger, and their address leads
// to them and away from them.
const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const { CommitteeRows } = await import('@/features/profile/components/committee-rows')

const t = ru.privacy
const sheet = () => screen.getByTestId<HTMLDialogElement>('me-sheet')
const link = (name: string) => within(screen.getByTestId(`me-row-${name}`)).getByRole('link')
/** The page before this one, as the browser would name it */
const cameFrom = (url: string | null) =>
  vi.stubGlobal('navigation', { currentEntry: { index: url ? 1 : 0 }, entries: () => (url ? [{ url }, {}] : [{}]) })

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe('who has them', () => {
  it.each([
    [null, false],
    [5, false],
    [8, false],
    [9, true],
    [11, true],
  ])('grade %s: %s', (grade, has) => expect(hasCommittee(grade)).toBe(has))
})

describe('the rows', () => {
  it('are links to the address of their sheet, with nothing open', () => {
    renderWithIntl(<CommitteeRows sheet={null}>{null}</CommitteeRows>)
    expect(link('committee-preview').getAttribute('href')).toBe('/me?sheet=committee-preview')
    expect(link('committee-preview').textContent).toContain(t.preview)
    expect(link('profile-views').getAttribute('href')).toBe(meSheetHref('profile-views'))
    expect(link('profile-views').textContent).toContain(t.viewers)
    expect(sheet().open).toBe(false)
  })

  it('a tap asks for the address, a tap for a new tab is left to the browser', async () => {
    renderWithIntl(<CommitteeRows sheet={null}>{null}</CommitteeRows>)
    await act(async () => void fireEvent.click(link('profile-views')))
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/me?sheet=profile-views', { scroll: false })
    let taken: boolean | undefined
    const left = (event: Event) => {
      taken = event.defaultPrevented
      event.preventDefault() // no browser here that could open a tab
    }
    window.addEventListener('click', left, { once: true })
    fireEvent.click(link('profile-views'), { metaKey: true })
    expect(taken).toBe(false)
    expect(router.push).toHaveBeenCalledOnce()
  })
})

describe('the sheet of the address', () => {
  it('is open, with its title and its content', () => {
    renderWithIntl(<CommitteeRows sheet="profile-views">Demo University</CommitteeRows>)
    expect(sheet().open).toBe(true)
    expect(within(sheet()).getByRole('heading', { name: t.viewers })).toBeTruthy()
    expect(sheet().textContent).toContain('Demo University')
  })

  it.each([
    ['the profile', 'http://localhost:3000/me', 'back'],
    ['the settings', 'http://localhost:3000/me/settings?section=privacy', 'back'],
    ['another page', 'http://localhost:3000/home', 'replace'],
    ['a page with a similar address', 'http://localhost:3000/members', 'replace'],
    ['nowhere: the visit began here', null, 'replace'],
  ] as const)('closed after coming from %s', async (_, before, way) => {
    cameFrom(before)
    renderWithIntl(<CommitteeRows sheet="committee-preview">text</CommitteeRows>)
    await act(async () => void fireEvent.click(within(sheet()).getByRole('button', { name: ru.ui.close })))
    if (way === 'back') {
      expect(router.back).toHaveBeenCalledOnce()
      expect(router.replace).not.toHaveBeenCalled()
    } else {
      expect(router.replace).toHaveBeenCalledExactlyOnceWith('/me', { scroll: false })
      expect(router.back).not.toHaveBeenCalled()
    }
  })

  it('Back closes it too, and a later visit opens the other one', () => {
    const { rerender } = renderWithIntl(<CommitteeRows sheet="committee-preview">first</CommitteeRows>)
    rerender(inIntl(<CommitteeRows sheet={null}>{null}</CommitteeRows>))
    expect(router.back).not.toHaveBeenCalled()
    rerender(inIntl(<CommitteeRows sheet="profile-views">second</CommitteeRows>))
    expect(sheet().open).toBe(true)
    expect(sheet().textContent).toContain('second')
    expect(sheet().textContent).not.toContain('first')
  })
})
