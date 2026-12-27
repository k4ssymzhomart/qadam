import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { ShortlistToggle, type ShortlistAction } from '@/components/committee/shortlist-toggle'
import { keepStar, StarsOwner } from '@/components/committee/stars'
import { StudentCard } from '@/components/committee/student-card'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { StudentCardItem } from '@/features/committee/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

// docs/02 §5.7.5 [F1.3], P5-S8 and P5-S11: a row of the search and of the shortlist.
const links = vi.hoisted(() => ({ prefetch: [] as unknown[] }))
vi.mock('next/link', () => ({
  default: ({ prefetch, ...props }: ComponentProps<'a'> & { prefetch?: unknown }) => {
    links.prefetch.push(prefetch)
    return <a {...props} />
  },
}))

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const t = ru.committee
const student: StudentCardItem = {
  id: 's1',
  name: 'Аружан С.',
  avatar: 'compass',
  line: '10 класс · BINOM School, Астана',
  tags: ['Экология', 'Биология', 'Python', 'Химия', 'Физика'],
  counts: { projects: 3, research: 0, hours: 12.5, certificates: 5 },
  saved: false,
  note: null,
}
const action = vi.fn<ShortlistAction>()
const later = () => {
  let answer: (result: ActionResult<{ on: boolean; note?: string }>) => void = () => {}
  action.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  return (result: ActionResult<{ on: boolean; note?: string }>) => act(async () => answer(result))
}
const REFUSED = { ok: false, error: { key: 'errors.generic' } } as const

const page = (props: Partial<ComponentProps<typeof StudentCard>> = {}) =>
  inIntl(
    <ToastProvider>
      <StudentCard student={student} star={action} {...props} />
      <Toaster />
    </ToastProvider>,
  )
const show = (props?: Partial<ComponentProps<typeof StudentCard>>) => renderWithIntl(page(props))
const starOf = () => screen.getByTestId('student-card-shortlist')
const tap = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const pressed = () => starOf().getAttribute('aria-pressed')

let viewers = 0
beforeEach(() => {
  renderWithIntl(<StarsOwner viewerId={`viewer-${(viewers += 1)}`} />).unmount() // the stars of the last test
  links.prefetch.length = 0
  action.mockReset().mockImplementation(async ({ on }) => ({ ok: true, data: { on } }))
})

describe('StudentCard', () => {
  it('knows the display name and confirmed numbers: no legal name, mark or contact has a field', () => {
    expectTypeOf<keyof StudentCardItem>().toEqualTypeOf<
      'id' | 'name' | 'avatar' | 'line' | 'tags' | 'counts' | 'saved' | 'note'
    >()
    expectTypeOf<keyof StudentCardItem['counts']>().toEqualTypeOf<'projects' | 'research' | 'hours' | 'certificates'>()
  })

  it('leads to the portfolio and never prefetches it: every opening is written into the audit log', () => {
    show()
    const link = screen.getByRole('link', { name: student.name })
    expect(link.getAttribute('href')).toBe('/committee/students/s1')
    expect(link.closest('h3')).toBeTruthy()
    expect(links.prefetch).not.toHaveLength(0)
    expect(new Set(links.prefetch)).toEqual(new Set([false]))
  })

  it('shows three topics, and says how many more there are', () => {
    show()
    for (const tag of ['Экология', 'Биология', 'Python']) expect(screen.getByText(tag)).toBeTruthy()
    expect(screen.queryByText('Химия')).toBeNull()
    expect(screen.getByText('+2').closest('[aria-hidden]')).toBeTruthy()
    expect(screen.getByText(t.moreTags.replace(/\{n.*/, ''), { exact: false }).textContent).toContain('2')
  })

  it('a zero is a number; what the shortlist does not know is left out', () => {
    const { unmount } = show()
    const pairs = () => screen.getAllByRole('term').map((e) => [e.textContent, e.nextSibling?.textContent])
    expect(pairs()).toEqual([
      [t.sections.projects, '3'],
      [t.sections.research, '0'],
      [t.filter.hours, '12,5'],
      [t.sections.certificates, '5'],
    ])
    unmount()
    show({ student: { ...student, counts: { hours: 46 }, tags: [] } })
    expect(pairs()).toEqual([[t.filter.hours, '46']])
  })

  it('my note with its line breaks, named for a screen reader; the buttons of the shortlist lie above the link', () => {
    show({ student: { ...student, note: 'Спросить школу.\nПрограмма «Экология».' }, actions: <button>Заметка</button> })
    expect(screen.getByTestId('student-card-note').textContent).toBe(
      `${t.note}: Спросить школу.\nПрограмма «Экология».`,
    )
    expect(screen.getByText('Заметка').parentElement!.className).toContain('z-10')
  })

  it('has no star where the page gives no action', () => {
    show({ star: undefined })
    expect(screen.queryByTestId('student-card-shortlist')).toBeNull()
  })

  it('is one item of a list when the list asks for it', () => {
    show({ as: 'li' })
    expect(within(screen.getByRole('listitem')).getByTestId('student-card').dataset.id).toBe('s1')
  })
})

describe('ShortlistToggle', () => {
  it('names the student, answers at once and tells the list only when the server has agreed', async () => {
    const onStar = vi.fn()
    show({ onStar })
    expect(starOf().getAttribute('aria-label')).toBe(t.starNamed.replace('{name}', student.name))
    const answer = later()
    await tap(starOf())
    expect(pressed()).toBe('true')
    expect(starOf().getAttribute('aria-busy')).toBe('true')
    expect(onStar).not.toHaveBeenCalled()
    await answer({ ok: true, data: { on: true } })
    expect(pressed()).toBe('true')
    expect(onStar).toHaveBeenCalledExactlyOnceWith(true)
    expect(action.mock.calls).toEqual([[{ studentId: 's1', on: true }]])
    expect(screen.queryByTestId('toast')).toBeNull() // the star says it by itself
  })

  it('goes back when the server refuses, and says why', async () => {
    const onStar = vi.fn()
    show({ onStar })
    const answer = later()
    await tap(starOf())
    expect(pressed()).toBe('true')
    await answer(REFUSED)
    expect(pressed()).toBe('false')
    expect(screen.getByTestId('toast').textContent).toContain(ru.errors.generic)
    expect(onStar).not.toHaveBeenCalled()
  })

  it('a second tap waits for the first; after it the star can be taken away again', async () => {
    show()
    const answer = later()
    await tap(starOf())
    await tap(starOf())
    expect(action).toHaveBeenCalledOnce()
    await answer({ ok: true, data: { on: true } })
    await tap(starOf())
    expect(action.mock.calls.at(-1)).toEqual([{ studentId: 's1', on: false }])
    expect(pressed()).toBe('false')
  })

  it('believes the list when it comes with news, e.g. after a refresh', () => {
    const { rerender } = show()
    expect(pressed()).toBe('false')
    rerender(inIntl(page({ student: { ...student, saved: true } })))
    expect(pressed()).toBe('true')
  })

  it('Back brings the list of before, and the star that was given since: here, or on the page of the student', async () => {
    const before = show()
    await tap(starOf())
    before.unmount()
    const list = show() // the same list, which knows nothing of it
    expect(pressed()).toBe('true')
    act(() => keepStar('s1', false)) // taken off again elsewhere
    expect(pressed()).toBe('false')
    list.unmount()
    show({ student: { ...student, saved: true } })
    expect(pressed()).toBe('false')
  })

  it('a refused tap is not remembered', async () => {
    action.mockResolvedValue(REFUSED)
    const before = show()
    await tap(starOf())
    before.unmount()
    show()
    expect(pressed()).toBe('false')
  })

  it('the next person on this device starts with their own list', async () => {
    const before = show()
    await tap(starOf())
    before.unmount()
    renderWithIntl(<StarsOwner viewerId="somebody-else" />)
    show()
    expect(pressed()).toBe('false')
  })

  it('a note goes with the star: a toast says so and brings both back', async () => {
    show({ student: { ...student, saved: true } })
    action.mockResolvedValueOnce({ ok: true, data: { on: false, note: 'Грант' } })
    await tap(starOf())
    expect(pressed()).toBe('false')
    expect(screen.getByTestId('toast').textContent).toContain(t.removed)
    await tap(screen.getByRole('button', { name: ru.volunteer.undo }))
    expect(action.mock.calls.at(-1)).toEqual([{ studentId: 's1', on: true, note: 'Грант' }])
    expect(pressed()).toBe('true')
  })

  it('the next tap brings the note back as well, also on another page; a student without a note has none', async () => {
    const before = show({ student: { ...student, saved: true } })
    action.mockResolvedValueOnce({ ok: true, data: { on: false, note: 'Грант' } })
    await tap(starOf())
    before.unmount()
    show({ student: { ...student, saved: true } })
    expect(pressed()).toBe('false')
    await tap(starOf())
    expect(action.mock.calls.at(-1)).toEqual([{ studentId: 's1', on: true, note: 'Грант' }])
    await tap(starOf()) // the answer says that there was no note this time
    await tap(starOf())
    expect(action.mock.calls.at(-1)).toEqual([{ studentId: 's1', on: true }])
  })

  it('as a button its words change, so it is no switch, and a toast says what has happened', async () => {
    renderWithIntl(
      <ToastProvider>
        <ShortlistToggle variant="button" studentId="s1" name="Аружан С." saved action={action} data-testid="star" />
        <Toaster />
      </ToastProvider>,
    )
    const button = screen.getByTestId('star')
    expect(button.textContent).toBe(t.shortlistRemove)
    expect(button.hasAttribute('aria-pressed')).toBe(false)
    await tap(button)
    expect(button.textContent).toBe(t.shortlistAdd)
    expect(screen.getByTestId('toast').textContent).toContain(t.removed)
  })
})
