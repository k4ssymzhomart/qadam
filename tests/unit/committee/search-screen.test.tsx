import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import { committeeHref, emptyCommitteeQuery, parseCommitteeQuery } from '@/features/committee/filters'
import type { StudentCardItem, StudentsPage } from '@/features/committee/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// P5-S8 and S9 [F1.3], docs/02 §7.21: the address holds the search, and the page never asks for a portfolio by itself.
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => '/committee',
}))
const links = vi.hoisted(() => ({ students: [] as unknown[] }))
vi.mock('next/link', () => ({
  default: ({ prefetch, ...props }: ComponentProps<'a'> & { prefetch?: unknown }) => {
    if (String(props.href).startsWith('/committee/students/')) links.students.push(prefetch)
    return <a {...props} />
  },
}))
const actions = {
  countCommitteeResults: vi.fn<(input: unknown) => Promise<ActionResult<{ n: number; more: boolean }>>>(),
  loadMoreStudents: vi.fn<(input: unknown) => Promise<ActionResult<StudentsPage>>>(),
}
vi.mock('@/features/committee/actions', () => actions)
const trackClientEvent = vi.fn<(name: string, props: unknown, standalone: boolean) => Promise<void>>(async () => {})
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent }))

const { SearchScreen } = await import('@/features/committee/components/search-screen')

const t = ru.committee
const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const tap = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const press = (id: string) => tap(by(id))

const student = (id: string, over: Partial<StudentCardItem> = {}): StudentCardItem => ({
  id,
  name: `Имя ${id}`,
  avatar: null,
  line: '10 класс · BINOM School',
  tags: ['Экология', 'Python', 'Химия', 'Физика'],
  counts: { projects: 2, research: 1, hours: 12.5, certificates: 3 },
  saved: false,
  note: null,
  ...over,
})
const students = (n: number, from = 0) => Array.from({ length: n }, (_, i) => student(`s${from + i + 1}`))
const answer = (items: StudentCardItem[], over: Partial<StudentsPage> = {}): StudentsPage => ({
  items,
  offset: 0,
  next: null,
  ...over,
})
const star = vi.fn(async ({ on }: { on: boolean }) => ({ ok: true as const, data: { on } }))
type Props = ComponentProps<typeof SearchScreen>
const SCHOOLS = [{ id: '00000000-0000-4000-a000-000000000001', name: 'BINOM School' }]
const page = (address: string, of: StudentsPage, over: Partial<Props> = {}) => (
  <ToastProvider>
    <SearchScreen
      query={parseCommitteeQuery(Object.fromEntries(new URL(address, 'http://x').searchParams))}
      page={of}
      schools={SCHOOLS}
      star={star}
      {...over}
    />
    <Toaster />
  </ToastProvider>
)
const show = (address: string, of: StudentsPage, over?: Partial<Props>) => renderWithIntl(page(address, of, over))

const width = (desktop: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: desktop && query.includes('75rem'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  links.students.length = 0
  localStorage.clear()
  localStorage.setItem('qadam:committee:intro', '1')
  width(false)
  actions.countCommitteeResults.mockResolvedValue({ ok: true, data: { n: 3, more: false } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the count', () => {
  it('is the number of students once the last one is here', () => {
    show('/committee', answer(students(3)))
    expect(textOf(by('committee-count'))).toBe('3 ученика')
    expect(screen.getAllByTestId('student-card')).toHaveLength(3)
  })

  it('never pretends to be a total: with more to come it says «20+»', () => {
    show('/committee', answer(students(20), { next: 20 }))
    expect(textOf(by('committee-count'))).toBe('20+ учеников')
  })

  it('goes on with «Показать ещё»; the keyboard stands on the first new student, and nobody comes twice', async () => {
    actions.loadMoreStudents.mockResolvedValue({ ok: true, data: answer([student('s20'), ...students(2, 20)]) })
    show('/committee?dir=ecology', answer(students(20), { next: 20 }))
    await press('committee-show-more')
    expect(actions.loadMoreStudents.mock.calls).toEqual([
      [{ query: { ...emptyCommitteeQuery, directions: ['ecology'] }, offset: 20 }],
    ])
    expect(screen.getAllByTestId('student-card')).toHaveLength(22)
    expect(textOf(by('committee-count'))).toBe('22 ученика')
    expect(document.activeElement?.getAttribute('href')).toBe('/committee/students/s21')
    expect(maybe('committee-show-more')).toBeNull()
  })

  it('Back shows the added students again, although the page brings its old answer', async () => {
    actions.loadMoreStudents.mockResolvedValue({ ok: true, data: answer(students(2, 20)) })
    const first = answer(students(20), { next: 20 })
    const before = show('/committee', first)
    await press('committee-show-more')
    before.unmount()
    show('/committee', first)
    expect(screen.getAllByTestId('student-card')).toHaveLength(22)
  })

  it('a refusal of «Показать ещё» leaves the list and the button', async () => {
    actions.loadMoreStudents.mockResolvedValue({ ok: false, error: { key: 'errors.generic' } })
    show('/committee', answer(students(20), { next: 20 }))
    await press('committee-show-more')
    expect(screen.getAllByTestId('student-card')).toHaveLength(20)
    expect(textOf(by('toast'))).toContain(ru.errors.generic)
    expect(maybe('committee-show-more')).not.toBeNull()
  })
})

describe('the two empty states', () => {
  it('nobody is open to committees: what will make somebody appear, and nothing to reset', () => {
    show('/committee', answer([]))
    expect(textOf(by('committee-empty'))).toContain(t.empty)
    expect(textOf(by('committee-empty'))).toContain(t.emptyBody)
    expect([maybe('committee-reset'), maybe('committee-nothing-found')]).toEqual([null, null])
  })

  it('nobody fits: the way back to everybody', async () => {
    show('/committee?q=вода&dir=ecology', answer([]))
    expect(textOf(by('committee-nothing-found'))).toContain(t.filteredEmpty)
    await press('committee-reset')
    expect(router.push.mock.calls).toEqual([['/committee', { scroll: false }]])
  })
})

describe('the search', () => {
  const type = async (text: string) => {
    fireEvent.change(by('committee-search-input'), { target: { value: text } })
    await wait(300)
  }

  it('waits until the typing stops and replaces the address, so that Back leaves the page', async () => {
    show('/committee?dir=ecology', answer(students(3)))
    fireEvent.change(by('committee-search-input'), { target: { value: 'ар' } })
    await wait(100)
    expect(router.replace).not.toHaveBeenCalled()
    await type('  арұ ')
    expect(router.replace.mock.calls).toEqual([
      [committeeHref({ ...emptyCommitteeQuery, q: 'арұ', directions: ['ecology'] }), { scroll: false }],
    ])
    expect(router.push).not.toHaveBeenCalled()
  })

  it('one letter is no search: it is said, and nothing is asked', async () => {
    show('/committee', answer(students(3)))
    await type('а')
    expect(router.replace).not.toHaveBeenCalled()
    expect(screen.getByText(ru.search.minChars)).not.toBeNull()
  })

  it('without a connection it says so, keeps the text and searches when the connection is back', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    show('/committee', answer(students(3)))
    await type('вода')
    expect(router.replace).not.toHaveBeenCalled()
    expect(textOf(by('toast'))).toContain(ru.ui.offlineAction)
    expect((by('committee-search-input') as HTMLInputElement).value).toBe('вода')
    online.mockReturnValue(true)
    act(() => void window.dispatchEvent(new Event('online')))
    await wait(300)
    expect(router.replace).toHaveBeenCalledOnce()
    online.mockRestore()
  })
})

describe('the chips', () => {
  it('each leads to another address; what has no quick chip gets one that takes it off', async () => {
    show('/committee?dir=ecology&skill=python', answer(students(3)))
    expect(by('filter-quick-ecology').getAttribute('aria-pressed')).toBe('true')
    await press('filter-quick-defended')
    expect(router.push.mock.lastCall).toEqual([
      '/committee?dir=ecology&skill=python&ach=project_defense',
      { scroll: false },
    ])
    await tap(screen.getByRole('button', { name: /python/i }))
    expect(router.push.mock.lastCall?.[0]).toBe('/committee?dir=ecology')
    expect(textOf(by('filter-trigger'))).toContain('2')
  })
})

describe('the sheet', () => {
  const open = async (address = '/committee', of = answer(students(3))) => {
    show(address, of)
    await press('filter-trigger')
  }

  it('counts while something is chosen, and the page moves only with «Показать {n}»', async () => {
    await open()
    expect(textOf(by('filter-apply'))).toBe('Показать 3') // the page knows it already
    await wait(300)
    expect(actions.countCommitteeResults).not.toHaveBeenCalled()
    actions.countCommitteeResults.mockResolvedValue({ ok: true, data: { n: 2, more: false } })
    await press('filter-direction-ecology')
    await press('filter-achievement-project_defense')
    expect(textOf(by('filter-apply'))).toBe('Показать …')
    await wait(300)
    expect(actions.countCommitteeResults.mock.calls).toEqual([
      [{ query: { ...emptyCommitteeQuery, directions: ['ecology'], achievements: ['project_defense'] } }],
    ])
    expect(textOf(by('filter-apply'))).toBe('Показать 2')
    expect(router.push).not.toHaveBeenCalled()
    await press('filter-apply')
    expect(router.push.mock.calls).toEqual([['/committee?dir=ecology&ach=project_defense', { scroll: false }]])
  })

  it('says «50+» when it did not count to the end', async () => {
    actions.countCommitteeResults.mockResolvedValue({ ok: true, data: { n: 50, more: true } })
    await open('/committee', answer(students(20), { next: 20 }))
    await wait(300)
    expect(textOf(by('filter-apply'))).toBe('Показать 50+')
    expect(textOf(within(by('committee-filter-sheet')).getByRole('status'))).toBe('50+ учеников')
  })

  it('a skill that is written and not added counts as chosen, in the number and in the address', async () => {
    await open()
    fireEvent.change(by('filter-skill-input'), { target: { value: 'Python' } })
    await wait(300)
    expect(actions.countCommitteeResults.mock.lastCall?.[0]).toMatchObject({ query: { skills: ['python'] } })
    await press('filter-apply')
    expect(router.push.mock.lastCall?.[0]).toBe('/committee?skill=python')
  })

  it('Esc while a skill is half typed closes it for good, and the list stays as it was', async () => {
    await open()
    const field = by('filter-skill-input')
    fireEvent.change(field, { target: { value: 'питон' } })
    await act(async () => {
      fireEvent(by('committee-filter-sheet'), new Event('cancel', { cancelable: true }))
      fireEvent.blur(field) // the browser takes the focus back to «Фильтры»
    })
    await wait(300)
    expect(maybe('committee-filter-sheet')).toBeNull()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('«Сбросить» empties the sheet and keeps the search', async () => {
    await open('/committee?q=вода&dir=ecology&hours=10')
    await press('filter-reset')
    await press('filter-apply')
    expect(router.push.mock.lastCall?.[0]).toBe(committeeHref({ ...emptyCommitteeQuery, q: 'вода' }))
  })

  it('a count that fails leaves the button usable', async () => {
    actions.countCommitteeResults.mockRejectedValue(new Error('offline'))
    await open()
    await press('filter-hours-10')
    await wait(300)
    await press('filter-apply')
    expect(router.push.mock.lastCall?.[0]).toBe('/committee?hours=10')
  })

  it('names the schools only when there is a choice', async () => {
    await open()
    expect(maybe('filter-school')).toBeNull()
  })
})

describe('the notice of the first visit', () => {
  it('stays until it is read, once on this device, and is not in the HTML', async () => {
    localStorage.clear()
    expect(renderToString(inIntl(page('/committee', answer(students(1)))))).not.toContain('committee-intro')
    const before = show('/committee', answer(students(1)))
    expect(textOf(by('committee-intro'))).toContain(t.intro)
    await press('committee-intro-close')
    expect(maybe('committee-intro')).toBeNull()
    expect(document.activeElement).toBe(by('committee-results'))
    before.unmount()
    show('/committee', answer(students(1)))
    expect(maybe('committee-intro')).toBeNull()
  })
})

describe('from 1200 px on', () => {
  beforeEach(() => width(true))

  it('is a table with the filters beside it; the HTML holds the cards too, for a phone', () => {
    const html = renderToString(inIntl(page('/committee', answer(students(2)))))
    expect([html.includes('student-row'), html.includes('student-card')]).toEqual([true, true])
    show('/committee', answer(students(2)))
    expect([screen.getAllByTestId('student-row').length, screen.queryAllByTestId('student-card').length]).toEqual([
      2, 0,
    ])
    expect(maybe('committee-filter-column')).not.toBeNull()
    expect(screen.getAllByRole('columnheader').map(textOf)).toEqual([
      t.col.student,
      t.col.directions,
      t.sections.projects,
      t.sections.research,
      t.filter.hours,
      t.sections.certificates,
      t.shortlistAdd,
    ])
  })

  it('a row shows its details without asking the server for the portfolio', async () => {
    show('/committee', answer(students(2)))
    await tap(screen.getAllByTestId('student-row')[1]!)
    const glance = within(by('committee-glance'))
    expect(glance.getByRole('heading', { level: 2 }).textContent).toBe('Имя s2')
    expect(by('committee-glance-open').getAttribute('href')).toBe('/committee/students/s2')
    expect(glance.getByText(t.openNote)).not.toBeNull()
    expect([router.push, router.refresh].map((one) => one.mock.calls.length)).toEqual([0, 0])
    await press('committee-glance-close')
    expect(maybe('committee-glance')).toBeNull()
    expect(document.activeElement).toBe(screen.getAllByTestId('student-row')[1])
  })

  it('has pages, each with an address of its own', async () => {
    show('/committee?page=2', answer(students(20, 20), { offset: 20, next: 40 }))
    expect(textOf(by('committee-count'))).toBe('40+ учеников')
    await tap(screen.getByRole('button', { name: ru.ui.nextPage }))
    await tap(screen.getByRole('button', { name: ru.ui.prevPage }))
    expect(router.push.mock.calls.map(([to]) => to)).toEqual(['/committee?page=3', '/committee'])
  })

  it('cards instead of the table are remembered on this device', async () => {
    const before = show('/committee', answer(students(2)))
    await press('committee-view-cards')
    expect([screen.queryAllByTestId('student-row').length, screen.getAllByTestId('student-card').length]).toEqual([
      0, 2,
    ])
    before.unmount()
    show('/committee', answer(students(2)))
    expect(screen.getAllByTestId('student-card')).toHaveLength(2)
  })

  it('every choice of the column counts at once; «Сбросить» stands there while something is chosen', async () => {
    const { rerender } = show('/committee', answer(students(2)))
    expect(maybe('committee-column-reset')).toBeNull()
    await press('filter-direction-ecology')
    expect(router.push.mock.lastCall?.[0]).toBe('/committee?dir=ecology')
    rerender(inIntl(page('/committee?dir=ecology', answer(students(1)))))
    await press('committee-column-reset')
    expect(router.push.mock.lastCall?.[0]).toBe('/committee')
  })
})

describe('what leaves the page', () => {
  it('no link to a student is ever prefetched: the page writes a line into the audit log', async () => {
    show('/committee', answer(students(2))).unmount()
    width(true)
    show('/committee', answer(students(2)))
    await tap(screen.getAllByTestId('student-row')[0]!)
    expect(links.students.length).toBeGreaterThan(4)
    expect(new Set(links.students)).toEqual(new Set([false]))
  })

  it('one search is one event with ranges, and says whether somebody was opened', async () => {
    const { unmount } = show('/committee?q=вода&dir=ecology&hours=10', answer(students(7)))
    screen
      .getAllByTestId('student-card')[0]!
      .querySelector('a')!
      .addEventListener('click', (e) => e.preventDefault())
    await tap(screen.getAllByTestId('student-card')[0]!.querySelector('a')!)
    unmount()
    expect(trackClientEvent.mock.calls).toEqual([
      [
        'search_performed',
        { surface: 'committee', filters_count: 2, results_bucket: '5-9', clicked: true },
        expect.any(Boolean),
      ],
    ])
    expect(JSON.stringify(trackClientEvent.mock.calls)).not.toMatch(/вода|ecology|s1/)
  })

  it('the open list by itself is no search', () => {
    show('/committee', answer(students(7))).unmount()
    expect(trackClientEvent).not.toHaveBeenCalled()
  })
})
