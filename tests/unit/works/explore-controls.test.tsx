import { act, fireEvent, screen } from '@testing-library/react'
import { useEffect, useState, type ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { exploreQuery, parseExplore } from '@/features/explore/state'
import { PAGES_MAX } from '@/features/works/feed-state'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// Chips, search and «Показать ещё» of the showcase (P4-S17). What a list holds is tested with the queries.
let visit: (address: string) => void
const router = {
  push: vi.fn((address: string) => visit(address)),
  replace: vi.fn((address: string) => visit(address)),
}
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
// There is no router of Next here to follow a link
type LinkProps = ComponentProps<'a'> & { prefetch?: boolean; onNavigate?: (event: { preventDefault(): void }) => void }
vi.mock('next/link', () => ({
  default: ({ onNavigate, prefetch, ...rest }: LinkProps) => (
    <a
      {...rest}
      data-prefetch={prefetch}
      onClick={(event) => {
        event.preventDefault()
        onNavigate?.({ preventDefault: () => {} })
      }}
    />
  ),
}))

const { default: Link } = await import('next/link')
const { ExploreControls } = await import('@/features/explore/components/explore-controls')
const { ExploreEmpty } = await import('@/features/explore/components/explore-empty')
const { ShowMore } = await import('@/features/explore/components/explore-more')
const { ExploreSection } = await import('@/features/explore/components/explore-section')

const PAGE = 3
const at = (params: Record<string, string>) => `/explore?${new URLSearchParams(params)}`
/** The page: reads its state from the address, as the server does */
function Page({ start, total }: { start: string; total: number }) {
  const [address, setAddress] = useState(start)
  useEffect(() => {
    visit = setAddress
  }, [])
  const state = parseExplore(Object.fromEntries(new URL(address, 'https://q.test').searchParams))
  const all = state.chip === 'all'
  const shown = Math.min(state.page * PAGE, total)
  const more = total > shown
  return (
    <ExploreControls state={state} found={all && !exploreQuery(state) ? null : { shown, more }}>
      {total === 0 ? (
        <ExploreEmpty state={state} />
      ) : (
        <ExploreSection title="Работы" quiet={!all} all={all ? 'works' : undefined} data-testid="explore-works">
          {Array.from({ length: shown }, (_, i) => (
            <article key={i}>
              <h3>
                <button type="button">{`Работа ${i + 1}`}</button>
              </h3>
            </article>
          ))}
          {!all && <ShowMore shown={shown} more={more} />}
        </ExploreSection>
      )}
    </ExploreControls>
  )
}
const show = (start = '/explore', total = 8) =>
  renderWithIntl(
    <ToastProvider>
      <Page start={start} total={total} />
      <Toaster />
    </ToastProvider>,
  )
const search = () => screen.getByTestId<HTMLInputElement>('explore-search')
const type = (value: string) => fireEvent.change(search(), { target: { value } })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const tap = (id: string) => fireEvent.click(screen.getByTestId(id))
const chosen = () =>
  screen
    .getAllByTestId(/^explore-chip-/)
    .filter((chip) => chip.hasAttribute('aria-current'))
    .map((chip) => chip.dataset.testid)
const online = (value: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value)
  act(() => void window.dispatchEvent(new Event(value ? 'online' : 'offline')))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('the search', () => {
  it('asks once, 250 ms after the last letter, without a step in the history', async () => {
    show()
    type('в')
    await wait(200)
    type('вод')
    await wait(240)
    expect(router.replace).not.toHaveBeenCalled()
    await wait(20)
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(at({ q: 'вод' }), { scroll: false })
    expect(router.push).not.toHaveBeenCalled()
  })

  it('says how much it takes when somebody stops after one letter; the letter does not reach the address', async () => {
    show()
    type('в')
    await wait(100)
    expect(screen.queryByText(ru.explore.searchMin)).toBeNull()
    await wait(200)
    expect(screen.getByText(ru.explore.searchMin)).not.toBeNull()
    expect(document.getElementById(search().getAttribute('aria-describedby')!)!.textContent).toBe(ru.explore.searchMin)
    type('во')
    expect(screen.queryByText(ru.explore.searchMin)).toBeNull()
    await wait(300)
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(at({ q: 'во' }), { scroll: false })
  })

  it('shows everything again when the word goes, at once when the field is empty', async () => {
    show(at({ chip: 'projects', q: 'вода' }))
    type('')
    await wait(0)
    expect(router.replace).toHaveBeenLastCalledWith(at({ chip: 'projects' }), { scroll: false })
    type('вода')
    await wait(300)
    type('в')
    await wait(300)
    expect(router.replace).toHaveBeenLastCalledWith(at({ chip: 'projects' }), { scroll: false })
    expect(search().value).toBe('в')
  })

  it('keeps what was typed, and takes the word of an address that changed by itself', async () => {
    show(at({ q: 'вода' }))
    expect(search().value).toBe('вода')
    type('  река   Есиль ')
    await wait(300)
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(at({ q: 'река Есиль' }), { scroll: false })
    expect(search().value).toBe('  река   Есиль ')
    act(() => visit('/explore')) // Back
    await wait(300)
    expect(search().value).toBe('')
    expect(router.replace).toHaveBeenCalledOnce()
  })

  it('waits for the connection and then asks for the word that is still there', async () => {
    show()
    online(false)
    type('вода')
    await wait(300)
    expect(router.replace).not.toHaveBeenCalled()
    expect(screen.getByText(ru.ui.offlineAction)).not.toBeNull()
    online(true)
    await wait(300)
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(at({ q: 'вода' }), { scroll: false })
    expect(search().value).toBe('вода')
  })

  it('says how many it has found, like a chip; the whole showcase has no number', () => {
    show(at({ q: 'вода' }), 3)
    const said = () => screen.getAllByRole('status').map(textOf).filter(Boolean)
    const three = [ru.ui.found.replace('{n}', '3')]
    expect(said()).toEqual(three)
    act(() => visit(at({ chip: 'projects' })))
    expect(said()).toEqual(three)
    act(() => visit('/explore'))
    expect(said()).toEqual([])
  })
})

describe('the chips', () => {
  it('are steps in the history, keep the word and start from the first page', () => {
    show(at({ chip: 'projects', q: 'вода', page: '2' }))
    expect(chosen()).toEqual(['explore-chip-projects'])
    tap('explore-chip-research')
    expect(router.push).toHaveBeenCalledExactlyOnceWith(at({ chip: 'research', q: 'вода' }), { scroll: false })
    expect(chosen()).toEqual(['explore-chip-research'])
    tap('explore-chip-all')
    expect(router.push).toHaveBeenLastCalledWith(at({ q: 'вода' }), { scroll: false })
  })

  it('are links with an address of their own, which nobody asks for ahead', () => {
    show(at({ q: 'вода' }))
    const chip = screen.getByTestId('explore-chip-hackathons')
    expect(chip.getAttribute('href')).toBe(at({ chip: 'hackathons', q: 'вода' }))
    expect(chip.dataset.prefetch).toBe('false')
  })

  it('do nothing on the list that is there, and say so without a connection', () => {
    show(at({ chip: 'projects' }))
    tap('explore-chip-projects')
    online(false)
    tap('explore-chip-research')
    expect(router.push).not.toHaveBeenCalled()
    expect(chosen()).toEqual(['explore-chip-projects'])
    expect(screen.getByText(ru.ui.offlineAction)).not.toBeNull()
  })
})

describe('a section', () => {
  it('leads to all of its kind and keeps the word', () => {
    show(at({ q: 'вода' }))
    const link = screen.getByTestId('explore-all-works')
    expect(textOf(document.getElementById(link.getAttribute('aria-describedby')!))).toBe('Работы')
    link.focus()
    fireEvent.click(link)
    expect(router.push).toHaveBeenCalledExactlyOnceWith(at({ chip: 'works', q: 'вода' }), { scroll: false })
    // `works` has no chip of its own; the link went with its section, and the keyboard goes on from the list
    expect(chosen()).toEqual([])
    expect(document.activeElement).toBe(screen.getByTestId('explore-list'))
  })

  it('keeps its name for screen readers where the chip already says it', () => {
    show(at({ chip: 'projects' }))
    expect(screen.getByRole('region', { name: 'Работы' })).toBe(screen.getByTestId('explore-works'))
    expect(screen.getByRole('heading', { name: 'Работы' }).className).toBe('sr-only')
    expect(screen.queryByTestId('explore-all-works')).toBeNull()
  })
})

describe('a card', () => {
  const showCards = () =>
    renderWithIntl(
      <ToastProvider>
        <ExploreControls state={parseExplore({ chip: 'projects', page: '2' })} found={null}>
          <Link href="/explore/works/1">Датчик</Link>
          <Link href="/signup?role=student">Зарегистрироваться</Link>
        </ExploreControls>
        <Toaster />
      </ToastProvider>,
    )
  const card = () => screen.getByRole('link', { name: 'Датчик' })
  const list = () => screen.getByTestId('explore-list')

  it('opens its page; until that is here the list says that it is on its way', async () => {
    let arrive = () => {}
    router.push.mockImplementationOnce(() => new Promise<void>((done) => (arrive = done)) as never)
    showCards()
    expect([list().getAttribute('aria-busy'), list().className.includes('opacity-60')]).toEqual([null, false])
    fireEvent.click(card())
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/explore/works/1')
    expect([list().getAttribute('aria-busy'), list().className.includes('opacity-60')]).toEqual(['true', true])
    await act(async () => arrive())
    expect([list().getAttribute('aria-busy'), list().className.includes('opacity-60')]).toEqual([null, false])
  })

  it('leaves the list alone without a connection, and says so', () => {
    showCards()
    online(false)
    expect(fireEvent.click(card())).toBe(false) // or the browser would show its own page instead of the list
    expect(router.push).not.toHaveBeenCalled()
    expect(screen.getByText(ru.ui.offlineAction)).not.toBeNull()
  })

  it('leaves a new tab, and links to other pages, to the link itself', () => {
    showCards()
    for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) fireEvent.click(card(), { [key]: true })
    fireEvent.click(screen.getByRole('link', { name: 'Зарегистрироваться' }))
    expect(router.push).not.toHaveBeenCalled()
    expect(list().getAttribute('aria-busy')).toBeNull()
  })
})

describe('«Показать ещё»', () => {
  it('adds a page in place and goes on at the first new card', () => {
    show(at({ chip: 'projects', q: 'вода' }), 8)
    tap('explore-more')
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(at({ chip: 'projects', q: 'вода', page: '2' }), {
      scroll: false,
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Работа 4' }))
    tap('explore-more')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Работа 7' }))
    expect(screen.queryByTestId('explore-more')).toBeNull()
    expect(screen.getByText(ru.ui.end)).not.toBeNull()
  })

  it('has an end: no address asks for thousands of cards', () => {
    show(at({ chip: 'projects', page: String(PAGES_MAX) }), 1000)
    expect(screen.queryByTestId('explore-more')).toBeNull()
    expect(screen.queryByText(ru.ui.end)).toBeNull()
  })
})

describe('nothing to show', () => {
  const words = () => textOf(screen.getByTestId('explore-list'))

  it('says what will be here (docs/02 §7.33 row 16), each chip in its words', () => {
    show('/explore', 0)
    expect(words()).toBe(ru.explore.empty + ru.explore.emptyBody)
    tap('explore-chip-volunteering')
    expect(words()).toBe(ru.volunteer.empty + ru.explore.emptyPublicBody)
    tap('explore-chip-hackathons')
    expect(words()).toBe(ru.hackathons.empty + ru.explore.emptyPublicBody)
  })

  it('takes the word and the chip off when nothing fits', async () => {
    show(at({ chip: 'research', q: 'жжж' }), 0)
    expect(textOf(screen.getByTestId('explore-nothing-found'))).toContain(ru.ui.nothingFound)
    tap('explore-reset')
    await wait(300)
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/explore', { scroll: false })
    expect(router.replace).not.toHaveBeenCalled()
    expect([search().value, chosen()]).toEqual(['', ['explore-chip-all']])
  })
})
