import { act, fireEvent, screen, within } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { parseFeedFilters } from '@/features/volunteer/feed-filters'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { textOf } from './text-of'

let visit: (address: string) => void
const router = {
  push: vi.fn((address: string) => visit(address)),
  replace: vi.fn((address: string) => visit(address)),
}
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const countInitiatives = vi.fn<(input: { query: string }) => Promise<ActionResult<{ count: number }>>>()
vi.mock('@/features/volunteer/actions', () => ({ countInitiatives }))

const { FeedControls } = await import('@/features/volunteer/components/feed-controls')
const { NothingFound, ShowMore } = await import('@/features/volunteer/components/feed-more')

const t = ru.volunteer
/** The page: reads its filters from the address, as the server does */
function Page({ start, total }: { start: string; total: number }) {
  const [address, setAddress] = useState(start)
  useEffect(() => {
    visit = setAddress
  }, [])
  const filters = parseFeedFilters(Object.fromEntries(new URL(address, 'https://q.test').searchParams))
  const shown = Math.min(filters.n, total)
  return (
    <FeedControls filters={filters} total={filters.seg === 'mine' ? null : total} dates={{}}>
      {total === 0 ? <NothingFound /> : <ShowMore shown={shown} total={total} />}
    </FeedControls>
  )
}
const show = (start = '/volunteer', total = 12) =>
  renderWithIntl(
    <ToastProvider>
      <Page start={start} total={total} />
      <Toaster />
    </ToastProvider>,
  )
const search = () => screen.getByTestId<HTMLInputElement>('volunteer-search')
const type = (value: string) => fireEvent.change(search(), { target: { value } })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const online = (value: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value)
  act(() => void window.dispatchEvent(new Event(value ? 'online' : 'offline')))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  countInitiatives.mockImplementation(async ({ query }) => ({ ok: true, data: { count: query.length } }))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('search (P3-S1)', () => {
  it('asks once, 250 ms after the last letter, without a step in the history', async () => {
    show()
    type('с')
    await wait(200)
    type('суб')
    await wait(240)
    expect(router.replace).not.toHaveBeenCalled()
    await wait(20)
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/volunteer?${new URLSearchParams({ q: 'суб' })}`, {
      scroll: false,
    })
    expect(router.push).not.toHaveBeenCalled()
  })

  it('keeps what was typed: the address only has the tidied text', async () => {
    show()
    type('  сбор  книг ')
    await wait(300)
    expect(router.replace).toHaveBeenCalledWith(`/volunteer?${new URLSearchParams({ q: 'сбор книг' })}`, {
      scroll: false,
    })
    expect(search().value).toBe('  сбор  книг ')
  })

  it('takes the text of an address that changed by itself, e.g. by Back', async () => {
    show(`/volunteer?q=${encodeURIComponent('парк')}`)
    expect(search().value).toBe('парк')
    act(() => visit('/volunteer'))
    await wait(300)
    expect(search().value).toBe('')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('waits for the connection and then asks for the text that is still there', async () => {
    show()
    online(false)
    type('книг')
    await wait(300)
    expect(router.replace).not.toHaveBeenCalled()
    expect(screen.getByText(ru.ui.offlineAction)).not.toBeNull()
    online(true)
    await wait(300)
    expect(router.replace).toHaveBeenCalledOnce()
    expect(search().value).toBe('книг')
  })
})

describe('chips and segments', () => {
  it('are steps in the history, and start from the first page', async () => {
    show('/volunteer?n=60', 80)
    fireEvent.click(screen.getByTestId('volunteer-chip-week'))
    expect(router.push).toHaveBeenLastCalledWith('/volunteer?when=week', { scroll: false })
    fireEvent.click(screen.getByTestId('volunteer-chip-spots'))
    expect(router.push).toHaveBeenLastCalledWith('/volunteer?when=week&spots=free', { scroll: false })
  })

  it('«Мои» has nothing to search or to filter', () => {
    show()
    fireEvent.click(screen.getByTestId('volunteer-segment-mine'))
    expect(router.push).toHaveBeenCalledWith('/volunteer?seg=mine', { scroll: false })
    expect(screen.queryByTestId('volunteer-search')).toBeNull()
    expect(screen.queryByTestId('volunteer-filter-trigger')).toBeNull()
  })

  it('neither has a school without a single action', () => {
    show('/volunteer', 0)
    expect(screen.queryByTestId('volunteer-search')).toBeNull()
  })

  it('«Сбросить фильтры» takes the search and the filters off and gives the focus to the list', async () => {
    show(`/volunteer?when=week&q=${encodeURIComponent('жжж')}`, 0)
    const reset = screen.getByTestId('volunteer-reset')
    reset.focus()
    fireEvent.click(reset)
    await wait(300)
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/volunteer', { scroll: false })
    expect(document.activeElement).toBe(screen.getByTestId('volunteer-feed'))
  })

  it('«Показать ещё» adds a page in place', () => {
    show('/volunteer?when=month', 45)
    fireEvent.click(screen.getByTestId('volunteer-more'))
    expect(router.replace).toHaveBeenCalledWith('/volunteer?when=month&n=60', { scroll: false })
  })
})

describe('the filter sheet', () => {
  const open = () => {
    fireEvent.click(screen.getByTestId('volunteer-filter-trigger'))
    const sheet = within(screen.getByTestId('volunteer-filter-sheet'))
    return { tap: (id: string) => fireEvent.click(sheet.getByTestId(`volunteer-filter-${id}`)) }
  }
  const button = () => screen.getByTestId('volunteer-filter-show')

  it('begins with the count of the page and asks only for the last of several choices', async () => {
    show('/volunteer', 12)
    const { tap } = open()
    expect(textOf(button())).toBe('Показать 12')
    tap('when-today')
    await wait(100)
    tap('when-month')
    expect(textOf(button())).toBe('Показать …')
    await wait(260)
    expect(countInitiatives).toHaveBeenCalledExactlyOnceWith({ query: 'when=month' })
    expect(textOf(button())).toBe(`Показать ${'when=month'.length}`)
  })

  it('does not show a late answer about an earlier choice', async () => {
    const answers: Record<string, (count: number) => void> = {}
    countInitiatives.mockImplementation(
      ({ query }) => new Promise((done) => (answers[query] = (count) => done({ ok: true, data: { count } }))),
    )
    show()
    const { tap } = open()
    tap('format-online')
    await wait(260)
    tap('format-hybrid')
    await wait(260)
    await act(async () => answers['format=hybrid']!(2))
    await act(async () => answers['format=online']!(7))
    expect(textOf(button())).toBe('Показать 2')
  })

  it('still opens the list when the count fails', async () => {
    countInitiatives.mockRejectedValue(new Error('offline'))
    show()
    open().tap('organiser-school')
    await wait(300)
    expect(textOf(button())).toBe('Показать …')
    expect(router.push).not.toHaveBeenCalled() // nothing happens to the page before «Показать»
    fireEvent.click(button())
    expect(router.push).toHaveBeenCalledWith('/volunteer?org=school', { scroll: false })
  })

  it('a second tap takes a date off again, and a range asks for its days', async () => {
    show()
    const { tap } = open()
    tap('when-week')
    tap('when-week')
    await wait(300)
    expect(textOf(button())).toBe('Показать 12')
    tap('when-range')
    const sheet = within(screen.getByTestId('volunteer-filter-sheet'))
    fireEvent.change(sheet.getByTestId('volunteer-filter-from'), { target: { value: '2026-12-20' } })
    fireEvent.click(button())
    expect(router.push).toHaveBeenCalledWith('/volunteer?when=range&from=2026-12-20', { scroll: false })
  })

  it('«Сбросить» clears the choices and stays open; the search stays', async () => {
    show(`/volunteer?when=month&cat=it&q=${encodeURIComponent('парк')}`)
    open()
    fireEvent.click(screen.getByTestId('volunteer-filter-reset'))
    await wait(300)
    expect(countInitiatives).toHaveBeenLastCalledWith({ query: `${new URLSearchParams({ q: 'парк' })}` })
    expect(router.push).not.toHaveBeenCalled()
  })

  it('its choices stand in the bar as chips that take them off', () => {
    show('/volunteer?when=month&cat=it')
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.feed.thisMonth) }))
    expect(router.push).toHaveBeenCalledWith('/volunteer?cat=it', { scroll: false })
    expect(document.activeElement).toBe(screen.getByTestId('volunteer-filter-trigger'))
  })
})
