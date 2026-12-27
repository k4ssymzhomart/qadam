import { act, fireEvent, screen, within } from '@testing-library/react'
import { startTransition } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActionResult } from '@/lib/errors'
import type { SearchGroup, SearchSection } from '@/features/search/types'
import ru from '../../../messages/ru.json'
import { Navigates, renderWithIntl } from '../render'

// /search (P5-S14, docs/02 §7.34) [F5.1]: when it asks, which answer it shows, what the keyboard does, what it remembers.
type Asked = { q: string; section: string }
type Answer = ActionResult<SearchGroup[]>
const searchAll = vi.fn<(input: Asked) => Promise<Answer>>()
const trackClientEvent = vi.fn<(...all: unknown[]) => Promise<void>>(async () => {})
const router = { push: vi.fn(), back: vi.fn() }

vi.mock('@/features/search/actions', () => ({ searchAll: (input: Asked) => searchAll(input) }))
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent: (...all: unknown[]) => trackClientEvent(...all) }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => '/search',
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

const t = ru.search
const STUDENT: SearchSection[] = ['initiatives', 'works', 'hackathons', 'teams']
const hit = (id: string, title = id, href: string | null = `/projects/${id}`) => ({ id, title, subtitle: null, href })
const works = (...ids: string[]): SearchGroup => ({ section: 'works', hits: ids.map((id) => hit(id)) })
const teams = (...ids: string[]): SearchGroup => ({ section: 'teams', hits: ids.map((id) => hit(id)) })
const found = (...groups: SearchGroup[]): Answer => ({ ok: true, data: groups })

/** Every test has a page of its own: the screen keeps the last answer for whoever comes back */
async function open(props: { sections?: SearchSection[]; student?: boolean } = {}) {
  vi.resetModules()
  const { SearchScreen } = await import('@/features/search/components/search-screen')
  const pageOf = (viewerId: string) => (
    <Navigates>
      <SearchScreen
        viewerId={viewerId}
        sections={props.sections ?? STUDENT}
        student={props.student ?? true}
        home="/home"
      />
    </Navigates>
  )
  const ui = pageOf('aru')
  return { ...renderWithIntl(ui), ui, pageOf }
}
const field = () => screen.getByTestId<HTMLInputElement>('search-input')
const type = (value: string) => fireEvent.change(field(), { target: { value } })
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const titles = () => screen.queryAllByTestId('search-result').map((row) => row.dataset.id)
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
const search = async (value: string) => {
  type(value)
  await wait(250)
}
const asked = () => searchAll.mock.calls.map(([{ q }]) => q)
/** An answer that comes when the test says so */
function later() {
  let answer: (value: Answer) => void = () => {}
  searchAll.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
  return (value: Answer) => act(async () => answer(value))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '/search')
  searchAll.mockReset().mockImplementation(async ({ q }) => found(works(q)))
  window.scrollTo = () => {}
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('asking', () => {
  it('waits 250 ms after the last letter, and asks once', async () => {
    await open()
    for (const value of ['ес', 'еси', 'есиль']) {
      type(value)
      await wait(200)
    }
    expect(searchAll).not.toHaveBeenCalled()
    await wait(50)
    expect(searchAll).toHaveBeenCalledExactlyOnceWith({ q: 'есиль', section: 'all' })
    expect(titles()).toEqual(['есиль'])
    expect(window.location.search).toBe(`?q=${encodeURIComponent('есиль')}`)
  })

  it('needs two characters, and says so', async () => {
    await open()
    await search(' е ')
    expect(searchAll).not.toHaveBeenCalled()
    expect(screen.getByText(t.minChars)).toBeTruthy()
    expect(field().getAttribute('aria-describedby')).toBe(screen.getByText(t.minChars).closest('[role=status]')!.id)
    await search('ес')
    expect(screen.queryByText(t.minChars)).toBeNull()
    expect(asked()).toEqual(['ес'])
  })

  it('starts with the text and the chip of the address, without a keyboard over the list', async () => {
    window.history.replaceState(null, '', '/search?q=бот&s=teams')
    searchAll.mockResolvedValue(found(works('w'), teams('team')))
    await open()
    await wait(0)
    expect(field().value).toBe('бот')
    expect(document.activeElement).not.toBe(field())
    expect(titles()).toEqual(['team'])
    expect(screen.getByTestId<HTMLInputElement>('search-chip-teams').checked).toBe(true)
  })

  it('an older answer never replaces a newer one, and what is typed over is never sent', async () => {
    await open()
    const first = later()
    await search('вода')
    await search('вода в')
    await search('вода в реке')
    expect(asked()).toEqual(['вода']) // one at a time: Next sends actions one after another
    expect(titles()).toEqual([])
    await first(found(works('old')))
    await wait(0)
    expect(asked()).toEqual(['вода', 'вода в реке'])
    expect(titles()).toEqual(['вода в реке'])
  })

  it('what was found stays until the next answer is there', async () => {
    await open()
    await search('во')
    const second = later()
    await search('вода')
    expect(titles()).toEqual(['во'])
    expect(screen.getByTestId('search-group-works').closest('[aria-busy]')!.getAttribute('aria-busy')).toBe('true')
    await second(found(works('вода')))
    expect(titles()).toEqual(['вода'])
    expect(document.querySelector('[aria-busy]')).toBeNull()
  })

  it('a failed one says so, keeps what was typed and asks again', async () => {
    searchAll.mockResolvedValueOnce({ ok: false, error: { key: 'errors.load' } })
    await open()
    await search('вода')
    const notice = screen.getByTestId('search-failed')
    expect(notice.textContent).toContain(ru.errors.load)
    expect(field().value).toBe('вода')
    expect(screen.queryByTestId('search-empty')).toBeNull()
    await act(async () => void fireEvent.click(within(notice).getByRole('button', { name: ru.ui.retry })))
    expect(titles()).toEqual(['вода'])
    expect(screen.queryByTestId('search-failed')).toBeNull()
  })

  it('a word that failed once is asked again, and says nothing of the failure before', async () => {
    searchAll.mockResolvedValueOnce({ ok: false, error: { key: 'errors.load' } })
    await open()
    await search('вода')
    expect(screen.getByTestId('search-failed')).toBeTruthy()
    await search('во')
    const again = later()
    await search('вода')
    expect(screen.queryByTestId('search-failed')).toBeNull()
    await again(found(works('вода')))
    expect(titles()).toEqual(['вода'])
  })

  it('one that nobody answers holds up no other word for longer than ten seconds', async () => {
    await open()
    const never = later()
    await search('вода')
    await wait(9_000)
    await search('вода в реке')
    expect(asked()).toEqual(['вода'])
    expect(screen.queryByTestId('search-failed')).toBeNull()
    await wait(1_000)
    expect(asked()).toEqual(['вода', 'вода в реке'])
    expect(titles()).toEqual(['вода в реке'])
    await never(found(works('old')))
    expect(titles()).toEqual(['вода в реке'])
  })

  it('after ten seconds without an answer it says so; one that comes after all still counts', async () => {
    await open()
    const slow = later()
    await search('вода')
    expect(screen.queryByTestId('search-failed')).toBeNull()
    await wait(10_000)
    expect(screen.getByTestId('search-failed').textContent).toContain(ru.errors.load)
    await slow(found(works('slow')))
    expect(titles()).toEqual(['slow'])
    expect(screen.queryByTestId('search-failed')).toBeNull()
  })

  it('«Повторить» frees the router of the question that hangs: Next sends its actions one after another', async () => {
    await open()
    later()
    await search('вода')
    await wait(10_000)
    const written = vi.spyOn(window.history, 'replaceState')
    searchAll.mockImplementationOnce(async ({ q }) => {
      expect(written).toHaveBeenCalledExactlyOnceWith(null, '', window.location.href)
      return found(works(q))
    })
    await act(
      async () =>
        void fireEvent.click(within(screen.getByTestId('search-failed')).getByRole('button', { name: ru.ui.retry })),
    )
    expect(asked()).toEqual(['вода', 'вода'])
    expect(titles()).toEqual(['вода'])
  })

  it('without a connection it says so at once, and asks when the connection is back', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await open()
    await search('вода')
    expect(searchAll).not.toHaveBeenCalled()
    expect(screen.getByTestId('search-failed')).toBeTruthy()
    online.mockReturnValue(true)
    await act(async () => void window.dispatchEvent(new Event('online')))
    await wait(0)
    expect(titles()).toEqual(['вода'])
  })

  it('signed out meanwhile: the sign-in page opens', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { redirect } = await import('next/navigation')
    await open()
    searchAll.mockImplementationOnce(async () => redirect('/login?next=/search'))
    await search('вода')
    expect(screen.getByTestId('next-page')).toBeTruthy()
  })
})

describe('what it shows', () => {
  it('has the chips of the role, and a chip filters without asking again', async () => {
    searchAll.mockResolvedValue(found(works('w1', 'w2'), teams('team')))
    await open()
    await search('бот')
    expect(screen.queryByTestId('search-chip-profiles')).toBeNull()
    expect(titles()).toEqual(['w1', 'w2', 'team'])
    expect(field().closest('form')!.textContent).toContain('3')
    fireEvent.click(screen.getByTestId('search-chip-teams'))
    expect(titles()).toEqual(['team'])
    expect(window.location.search).toContain('s=teams')
    fireEvent.click(screen.getByTestId('search-chip-hackathons'))
    expect(screen.getByTestId('search-empty').textContent).toContain(t.empty)
    expect(searchAll).toHaveBeenCalledOnce()
  })

  it('five rows of a section, and all of them under its chip', async () => {
    searchAll.mockResolvedValue(found(works('1', '2', '3', '4', '5', '6', '7'), teams('team')))
    await open()
    await search('бот')
    expect(titles()).toEqual(['1', '2', '3', '4', '5', 'team'])
    fireEvent.click(screen.getByTestId('search-more-works'))
    expect(titles()).toHaveLength(7)
    expect(screen.queryByTestId('search-more-works')).toBeNull()
  })

  it('a result that this role cannot open is no link', async () => {
    searchAll.mockResolvedValue(found({ section: 'profiles', hits: [hit('p', 'Аружан С.', null)] }))
    await open({ sections: [...STUDENT, 'profiles'], student: false })
    expect(field().placeholder).toBe(t.placeholderStaff)
    await search('аружан')
    const row = screen.getByTestId('search-result')
    expect(row.textContent).toContain('Аружан С.')
    expect(row.querySelector('a, button')).toBeNull()
  })

  it.each([
    [true, t.empty],
    [false, t.emptyStaff],
  ])('nothing found, student %s: «%s»', async (student, text) => {
    searchAll.mockResolvedValue(found())
    await open({ student })
    await search('жжж')
    expect(screen.getByTestId('search-empty').textContent).toBe(text)
  })
})

describe('the keyboard', () => {
  const inRows = () => document.activeElement!.closest<HTMLElement>('[data-id]')?.dataset.id

  it('goes from the field through the rows and back', async () => {
    searchAll.mockResolvedValue(found(works('w1', 'w2')))
    await open()
    await search('бот')
    act(() => field().focus())
    press('ArrowUp')
    expect(document.activeElement).toBe(field())
    press('ArrowDown')
    expect(inRows()).toBe('w1')
    press('ArrowDown')
    expect(inRows()).toBe('w2')
    press('ArrowDown')
    expect(inRows()).toBe('w2') // the last one
    press('ArrowUp')
    press('ArrowUp')
    expect(document.activeElement).toBe(field())
  })

  it('Escape: from a row to the field, then the text goes, then the page', async () => {
    window.history.pushState(null, '', '/search')
    await open()
    await search('бот')
    act(() => field().focus())
    press('ArrowDown')
    press('Escape')
    expect(document.activeElement).toBe(field())
    press('Escape')
    expect(field().value).toBe('')
    expect(router.back).not.toHaveBeenCalled()
    press('Escape')
    expect(router.back).toHaveBeenCalledOnce()
  })
})

describe('«Отмена»', () => {
  it('goes back', async () => {
    window.history.pushState(null, '', '/search')
    await open()
    fireEvent.click(screen.getByTestId('search-cancel'))
    expect(router.back).toHaveBeenCalledOnce()
  })

  it('opens the home page of the role when the visit began here', async () => {
    vi.stubGlobal('navigation', { canGoBack: false })
    await open()
    fireEvent.click(screen.getByTestId('search-cancel'))
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/home')
  })
})

describe('«Недавние»', () => {
  const recent = () => screen.queryAllByTestId('search-recent-item').map((row) => row.textContent)

  it('keeps one search once, however many answers it had, and none that found nothing', async () => {
    await open()
    for (const value of ['ес', 'еси', 'есиль', 'еси']) await search(value)
    searchAll.mockResolvedValueOnce(found())
    await search('жжж')
    expect(recent()).toEqual(['есиль']) // under the empty state as well: a way on
    await search('вода')
    await search('')
    expect(recent()).toEqual(['вода', 'есиль'])
  })

  it('a tap searches again, «Очистить» forgets them all', async () => {
    localStorage.setItem('qadam:search:recent', JSON.stringify(['вода', 'есиль']))
    await open()
    await act(
      async () => void fireEvent.click(within(screen.getAllByTestId('search-recent-item')[1]!).getByRole('button')),
    )
    expect(field().value).toBe('есиль')
    expect(titles()).toEqual(['есиль'])
    await search('')
    expect(recent()).toEqual(['есиль', 'вода'])
    fireEvent.click(screen.getByTestId('search-recent-clear'))
    expect(screen.queryByTestId('search-recent')).toBeNull()
    expect(document.activeElement).toBe(field())
    expect(localStorage.getItem('qadam:search:recent')).toBeNull()
  })
})

describe('on the way to another page', () => {
  /** A page that takes its time */
  const slowly = () => router.push.mockImplementation(() => startTransition(() => new Promise<void>(() => {})))
  const tap = (id: string) => act(async () => void fireEvent.click(document.querySelector(`[data-id="${id}"] a`)!))
  afterEach(() => void router.push.mockReset())

  it('a second tap does not ask for the same page again: a committee that opens a student is counted', async () => {
    slowly()
    searchAll.mockResolvedValue(
      found({ section: 'profiles', hits: [hit('s1', 'Аружан С.', '/committee/students/s1')] }),
    )
    await open({ sections: ['works', 'profiles'], student: false })
    await search('аружан')
    await tap('s1')
    await tap('s1')
    expect(router.push.mock.calls).toEqual([['/committee/students/s1']])
  })

  it('but another result may be the right one', async () => {
    slowly()
    searchAll.mockResolvedValue(found(works('w1', 'w2')))
    await open()
    await search('бот')
    await tap('w1')
    await tap('w2')
    await tap('w2')
    expect(router.push.mock.calls).toEqual([['/projects/w1'], ['/projects/w2']])
  })

  it.each([
    ['a tap on a result', () => tap('во')],
    ['«Отмена»', async () => void fireEvent.click(screen.getByTestId('search-cancel'))],
  ])('%s is the last word: the letters before it no longer change the address', async (_what, leave) => {
    slowly()
    await open()
    await search('во')
    type('вода')
    await leave()
    await wait(500)
    expect(window.location.search).toBe('?q=%D0%B2%D0%BE')
    // Whoever types on is still here
    await search('водар')
    expect(new URLSearchParams(window.location.search).get('q')).toBe('водар')
  })
})

describe('analytics', () => {
  it('one search is one event at its end, with numbers and never the words', async () => {
    const { unmount } = await open()
    for (const value of ['во', 'вода']) await search(value)
    expect(trackClientEvent).not.toHaveBeenCalled()
    searchAll.mockResolvedValueOnce(found())
    await search('жжж')
    fireEvent.click(screen.getByTestId('search-chip-works'))
    unmount()
    const props = trackClientEvent.mock.calls.map(([name, props]) => [name, props])
    expect(props).toEqual([
      ['search_performed', { surface: 'global', filters_count: 0, results_bucket: '1-2', clicked: false }],
      ['search_performed', { surface: 'global', filters_count: 1, results_bucket: '0', clicked: false }],
    ])
    expect(JSON.stringify(trackClientEvent.mock.calls)).not.toMatch(/вод|жжж/)
  })

  it('counts an opened result, and opens it without its words in the address', async () => {
    const { unmount } = await open()
    await search('вода')
    await act(async () => void fireEvent.click(screen.getByTestId('search-result').querySelector('a')!))
    expect(router.push).toHaveBeenCalledOnce()
    expect(router.push.mock.calls[0]![0]).not.toContain('q=')
    unmount()
    expect(trackClientEvent.mock.calls[0]![1]).toMatchObject({ clicked: true })
  })

  it('somebody else who signs in without a new page finds nothing of it, and asks for themselves', async () => {
    const { pageOf, unmount } = await open()
    searchAll.mockResolvedValueOnce(found(works('secret')))
    await search('омаров')
    expect(titles()).toEqual(['secret'])
    unmount()

    searchAll.mockResolvedValueOnce(found())
    renderWithIntl(pageOf('dana')) // Back, with the word still in the address
    expect(titles()).toEqual([])
    await wait(0)
    expect(asked()).toEqual(['омаров', 'омаров'])
    expect(titles()).toEqual([])
  })

  it('whoever comes back finds the list at once, without a question', async () => {
    const { ui, unmount } = await open()
    await search('вода')
    unmount()
    renderWithIntl(ui)
    expect(titles()).toEqual(['вода'])
    await wait(300)
    expect(searchAll).toHaveBeenCalledOnce()
  })
})
