import { act, fireEvent, screen, within } from '@testing-library/react'
import { startTransition, useEffect, useState, type ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { filterReviews, isNarrowed, parseReviewQueue } from '@/features/reviews/queue-filters'
import type { ReviewRow } from '@/features/reviews/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// /teacher/reviews (P5-S2, §6.2.2). Which work belongs to which segment is tested with the queries, the address with
// queue-filters.test.ts; here: what the controls do with them and what the list says.
let visit: (address: string) => void
const router = { push: vi.fn((address: string) => visit(address)), replace: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
vi.mock('next/link', () => ({ default: (props: ComponentProps<'a'>) => <a {...props} /> }))

const { QueueControls } = await import('@/features/reviews/components/queue-controls')
const { QueueList } = await import('@/features/reviews/components/queue-list')

const t = ru.teacher.review
const row = (id: string, change: Partial<ReviewRow> = {}): ReviewRow => ({
  key: id,
  id,
  title: `Работа ${id}`,
  type: 'project',
  subject: 'physics',
  subjectLabel: 'Физика',
  who: 'Жанов Ербол · 10 класс',
  authorGrade: 10,
  round: 1,
  status: 'submitted',
  decision: null,
  when: 'ждёт 2 дня',
  ...change,
})
const WAITING = [
  row('w-1', { type: 'research', round: 4 }),
  row('w-2', { subject: 'chemistry', subjectLabel: 'Химия', who: 'Нур Асель · 8 класс', authorGrade: 8 }),
  row('w-3', { who: 'Smart Astana · 3 ученика', round: 2 }),
]
const DONE = [
  row('w-9', { key: 'd-2', status: 'reviewed', decision: 'reviewed', when: '26 дек.', round: 2 }),
  row('w-9', { key: 'd-1', status: 'reviewed', decision: 'needs_revision', when: '20 дек.', round: 2 }),
]

type Rows = Partial<Record<'waiting' | 'mine' | 'done', ReviewRow[]>>
/** The page: reads its state from the address, as the server does, and hands over the rows that are left */
function Page({ start, waiting = [], mine = [], done = [] }: Rows & { start: string }) {
  const [address, setAddress] = useState(start)
  useEffect(() => {
    visit = (next) => startTransition(() => setAddress(next))
  }, [])
  const state = parseReviewQueue(Object.fromEntries(new URL(address, 'https://q.test').searchParams))
  const all = { waiting, mine, done }
  const rows = filterReviews(all[state.seg], state)
  const unique = <T,>(values: T[]) => [...new Set(values)]
  return (
    <QueueControls
      state={state}
      found={rows.length}
      counts={{ waiting: waiting.length, mine: mine.length, done: done.length }}
      subjects={unique(all[state.seg].map(({ subject }) => subject!)).map((value) => ({
        value,
        label: ru.common.subjects[value as 'physics'],
      }))}
      grades={unique(all[state.seg].map(({ authorGrade }) => authorGrade!)).sort((a, b) => a - b)}
    >
      <QueueList rows={rows} state={state} />
    </QueueControls>
  )
}
const show = (rows: Rows, query = '') =>
  renderWithIntl(
    <ToastProvider>
      <Page start={`/teacher/reviews${query}`} {...rows} />
      <Toaster />
    </ToastProvider>,
  )
const press = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const at = (id: string) => screen.getByTestId(id)
const none = (id: string) => expect(screen.queryByTestId(id)).toBeNull()
/** The list of a phone; the table from 1200 px holds the same rows and is told apart by its styles alone */
const list = () => within(at('review-queue-list')).getAllByRole('list')[0]!
const listed = () =>
  [...list().querySelectorAll('[data-testid="review-queue-row"]')].map((el) => el.getAttribute('data-id'))
const table = () => within(at('review-queue-table')).getAllByTestId('review-queue-row')
/** One filter through its chip: the values are a menu */
const pick = async (key: string, value: string) => {
  await press(at(`review-queue-filter-${key}`))
  await press(at(`review-queue-filter-${key}-${value}`))
}

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn()
  // A tablet: the values of a chip stand in a popover. No motion
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: !query.includes('no-preference'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
})
afterEach(() => void vi.restoreAllMocks())

describe('/teacher/reviews: the segments', () => {
  it('are tabs with their counts, and each has an address of its own', async () => {
    show({ waiting: WAITING, mine: [WAITING[0]!], done: DONE })
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map(textOf)).toEqual([`${t.seg.waiting} · 3`, `${t.seg.mine} · 1`, `${t.seg.done} · 2`])
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true')

    await press(at('review-queue-seg-done'))
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/teacher/reviews?seg=done', { scroll: false })
    expect(at('review-queue-seg-done').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel', { name: /Готово/ })).toBe(at('review-queue-list'))

    await press(at('review-queue-seg-waiting'))
    expect(router.push).toHaveBeenLastCalledWith('/teacher/reviews', { scroll: false })
  })

  it('«Ждут» says who, about what and since when; from the second round also which one', () => {
    show({ waiting: WAITING })
    expect(listed()).toEqual(['w-1', 'w-2', 'w-3'])
    const [first, second] = within(list()).getAllByRole('link')
    expect(first!.getAttribute('href')).toBe('/teacher/reviews/w-1')
    expect(textOf(first)).toContain('Жанов Ербол · 10 класс · Физика · ждёт 2 дня')
    expect(textOf(first)).toContain('Раунд 4')
    expect(textOf(second)).not.toContain('Раунд')
    expect(textOf(first)).not.toContain(ru.projects.status.submitted) // all of them wait
    expect(table().map(textOf)[0]).toContain(ru.projects.type.research)
  })

  it('«Готово» lists decisions: two on one work are two rows, each with its own answer and date', async () => {
    show({ done: DONE }, '?seg=done')
    expect(listed()).toEqual(['w-9', 'w-9'])
    const rows = within(list()).getAllByRole('link').map(textOf)
    expect(rows[0]).toMatch(new RegExp(`26 дек.*${ru.projects.status.reviewed}`))
    expect(rows[1]).toMatch(new RegExp(`20 дек.*${ru.projects.status.needs_revision}`))
    expect(table().map((el) => el.getAttribute('data-id'))).toEqual(['d-2', 'd-1'])
  })
})

describe('/teacher/reviews: the filters', () => {
  it('each one narrows the list and stands in the address; the chip then holds the filter and the choice', async () => {
    show({ waiting: WAITING })
    await pick('type', 'research')
    expect(router.push).toHaveBeenLastCalledWith('/teacher/reviews?type=research', { scroll: false })
    expect(listed()).toEqual(['w-1'])
    expect(screen.getByRole('button', { name: `${t.filter.type}: ${ru.projects.type.research}` })).toBe(
      at('review-queue-filter-type'),
    )
    expect(screen.getAllByRole('status').map(textOf)).toContain(ru.ui.found.replace('{n}', '1'))

    await pick('type', 'all')
    expect(router.push).toHaveBeenLastCalledWith('/teacher/reviews', { scroll: false })
    await pick('subject', 'chemistry')
    expect(listed()).toEqual(['w-2'])
    await pick('subject', 'all')
    await pick('grade', '10')
    expect(listed()).toEqual(['w-1', 'w-3'])
    await pick('round', '3')
    expect(router.push).toHaveBeenLastCalledWith('/teacher/reviews?grade=10&round=3', { scroll: false })
    expect(listed()).toEqual(['w-1']) // «3+»
  })

  it('the column of a desktop holds the same choice, and one button drops all of it but not the segment', async () => {
    show({ done: DONE }, '?seg=done&type=project&grade=10')
    const column = within(at('review-queue-filters'))
    const chosen = () => column.getAllByRole<HTMLInputElement>('radio').filter(({ checked }) => checked)
    expect(chosen().map(({ value }) => value)).toEqual(['project', 'null', '10', 'null'])
    await press(at('review-queue-pick-round-2'))
    expect(router.push).toHaveBeenLastCalledWith('/teacher/reviews?seg=done&type=project&grade=10&round=2', {
      scroll: false,
    })
    await press(column.getByRole('button', { name: ru.volunteer.feed.reset }))
    expect(router.push).toHaveBeenLastCalledWith('/teacher/reviews?seg=done', { scroll: false })
    expect(document.activeElement).toBe(at('review-queue-list')) // the button is gone
    expect(column.queryByRole('button')).toBeNull()
  })

  it('what came with a link stays there to be switched off, also when no work here has it', async () => {
    show({ waiting: WAITING }, '?subject=biology&grade=5')
    none('review-queue-row')
    expect(textOf(at('review-queue-filter-subject'))).toBe(ru.common.subjects.biology)
    expect(textOf(at('review-queue-filter-grade'))).toBe('5 класс')
    expect(textOf(at('review-queue-nothing-found'))).toContain(ru.ui.nothingFound)
    await press(at('review-queue-reset'))
    expect(router.push).toHaveBeenLastCalledWith('/teacher/reviews', { scroll: false })
    expect(listed()).toHaveLength(3)
  })

  it('the choice that is on already goes nowhere, and without a connection nothing moves', async () => {
    show({ waiting: WAITING })
    await pick('type', 'all')
    expect(router.push).not.toHaveBeenCalled()

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => void window.dispatchEvent(new Event('offline')))
    await press(at('review-queue-seg-done'))
    expect(router.push).not.toHaveBeenCalled()
    expect(textOf(at('toast'))).toContain(ru.ui.offlineAction)
    expect(at('review-queue-seg-waiting').getAttribute('aria-selected')).toBe('true')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    act(() => void window.dispatchEvent(new Event('online')))
  })
})

describe('/teacher/reviews: nothing there', () => {
  it.each([
    ['', t.empty, t.emptyBody],
    ['?seg=mine', t.emptyMine, t.emptyMineBody],
    ['?seg=done', t.emptyDone, t.emptyDoneBody],
  ])('%s says so in its own words, without filters', (query, title, body) => {
    show({}, query)
    expect(textOf(at('review-queue-empty'))).toBe(`${title}${body}`)
    none('review-queue-filter-type')
    none('review-queue-filters')
    expect(isNarrowed(parseReviewQueue({}))).toBe(false)
  })
})
