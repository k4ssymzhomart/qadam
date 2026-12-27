import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShortlistAction } from '@/components/committee/shortlist-toggle'
import { keepStar, StarsOwner } from '@/components/committee/stars'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import { NOTE_MAX, type StudentCardItem } from '@/features/committee/types'
import type { ActionResult, AppError } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// P5-S11 and S13 [FLOW4, F5.4], docs/02 §7.22: the private list, its notes and its export.
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => '/committee/shortlist',
}))
const links = vi.hoisted(() => ({ students: [] as unknown[] }))
vi.mock('next/link', () => ({
  default: ({ prefetch, ...props }: ComponentProps<'a'> & { prefetch?: unknown }) => {
    if (String(props.href).startsWith('/committee/students/')) links.students.push(prefetch)
    return <a {...props} />
  },
}))
const saveShortlistNote = vi.fn<(input: unknown) => Promise<ActionResult<{ note: string | null }>>>()
vi.mock('@/features/committee/actions', () => ({ saveShortlistNote }))
/** Who the browser is signed in as, for `whileSignedIn` */
const session = vi.hoisted(() => ({ id: 'me' as string | null }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: session.id ? { user: { id: session.id } } : null } }) },
  }),
}))

const { ShortlistScreen } = await import('@/features/committee/components/shortlist-screen')

const t = ru.committee
const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const tap = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const names = () => screen.queryAllByTestId('student-card').map((card) => within(card).getByRole('heading').textContent)
const cardOf = (name: string) =>
  screen.getAllByTestId('student-card').find((card) => within(card).getByRole('heading').textContent === name)!
const inCard = (name: string, id: string) => within(cardOf(name)).getByTestId(id)

const student = (id: string, note: string | null = null): StudentCardItem => ({
  id,
  name: `Имя ${id}`,
  avatar: null,
  line: '10 класс · BINOM School',
  tags: [],
  counts: { projects: 2, research: 1, hours: 12.5, certificates: 3 },
  saved: true,
  note,
})
const star = vi.fn<ShortlistAction>()
const page = (students: StudentCardItem[]) => (
  <ToastProvider>
    <ShortlistScreen viewerId="me" students={students} star={star} />
    <Toaster />
  </ToastProvider>
)
const show = (students: StudentCardItem[]) => renderWithIntl(page(students))
const REFUSED = { ok: false, error: { key: 'errors.generic' } } as const

let viewers = 0
beforeEach(() => {
  renderWithIntl(<StarsOwner viewerId={`viewer-${(viewers += 1)}`} />).unmount()
  vi.clearAllMocks()
  links.students.length = 0
  session.id = 'me'
  star.mockImplementation(async ({ on }) => ({ ok: true, data: { on } }))
  saveShortlistNote.mockImplementation(async (input) => ({
    ok: true,
    data: { note: (input as { note: string }).note.trim() || null },
  }))
})

describe('the list', () => {
  it('shows each student with the note, and no star: «Убрать» is the way out', () => {
    show([student('a', 'Позвонить школе'), student('b')])
    expect(names()).toEqual(['Имя a', 'Имя b'])
    expect(cardOf('Имя a').textContent).toContain('Позвонить школе')
    expect(maybe('student-card-shortlist')).toBeNull()
    expect(textOf(by('shortlist-count'))).toBe('2 ученика')
    expect(new Set(links.students)).toEqual(new Set([false])) // a prefetch would be a view
  })

  it('without anybody: the way to the search, and nothing to export', () => {
    show([])
    expect(textOf(by('shortlist-empty'))).toContain(t.shortlistEmpty)
    expect(screen.getByRole('link', { name: t.findStudents }).getAttribute('href')).toBe('/committee')
    expect(maybe('shortlist-export')).toBeNull()
  })
})

describe('«Убрать»', () => {
  it('takes the card away at once and says so', async () => {
    show([student('a'), student('b')])
    let answer: (result: ActionResult<{ on: boolean }>) => void = () => {}
    star.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    await tap(inCard('Имя a', 'shortlist-remove'))
    expect(names()).toEqual(['Имя b'])
    expect(maybe('toast')).toBeNull()
    await act(async () => answer({ ok: true, data: { on: false } }))
    expect(star.mock.calls).toEqual([[{ studentId: 'a', on: false }]])
    expect(textOf(by('toast'))).toContain(t.removed)
    expect(router.refresh).not.toHaveBeenCalled() // it could arrive on the page of a student: one more view
  })

  it('brings the card back to its place when the server refuses, with the reason', async () => {
    star.mockResolvedValue(REFUSED)
    show([student('a'), student('b', 'Сильный химик'), student('c')])
    await tap(inCard('Имя b', 'shortlist-remove'))
    expect(names()).toEqual(['Имя a', 'Имя b', 'Имя c'])
    expect(textOf(by('toast'))).toContain(ru.errors.generic)
  })

  it('brings it back also when the request is lost, and without a connection', async () => {
    star.mockRejectedValueOnce(new Error('Failed to fetch'))
    show([student('a'), student('b')])
    await tap(inCard('Имя a', 'shortlist-remove'))
    expect(names()).toEqual(['Имя a', 'Имя b'])
    expect(textOf(by('toast'))).toContain(ru.errors.generic)
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => void window.dispatchEvent(new Event('offline')))
    await tap(inCard('Имя b', 'shortlist-remove'))
    expect(names()).toEqual(['Имя a', 'Имя b'])
    expect(star).toHaveBeenCalledOnce()
    expect(textOf(by('toast'))).toContain(ru.ui.offlineAction)
    online.mockRestore()
  })

  it('«Отменить» brings back the student and the note, which would be lost otherwise', async () => {
    show([student('a'), student('b', 'Сильный химик')])
    await tap(inCard('Имя b', 'shortlist-remove'))
    await tap(within(by('toast')).getByRole('button', { name: ru.volunteer.undo }))
    expect(star.mock.lastCall).toEqual([{ studentId: 'b', on: true }])
    expect(saveShortlistNote.mock.calls).toEqual([[{ studentId: 'b', note: 'Сильный химик' }]])
    expect(names()).toEqual(['Имя a', 'Имя b'])
    expect(cardOf('Имя b').textContent).toContain('Сильный химик')
  })

  it('does not pretend that the note is back when only the star is', async () => {
    saveShortlistNote.mockResolvedValue(REFUSED)
    show([student('b', 'Сильный химик')])
    await tap(inCard('Имя b', 'shortlist-remove'))
    await tap(within(by('toast')).getByRole('button', { name: ru.volunteer.undo }))
    expect(names()).toEqual(['Имя b'])
    expect(cardOf('Имя b').textContent).not.toContain('Сильный химик')
    expect(screen.getAllByTestId('toast').map(textOf).join()).toContain(ru.errors.generic)
  })

  it('after the last one the page says that the list is empty', async () => {
    show([student('a')])
    await tap(inCard('Имя a', 'shortlist-remove'))
    expect(maybe('shortlist-empty')).not.toBeNull()
  })
})

describe('«Заметка»', () => {
  const write = async (name: string, text: string) => {
    await tap(inCard(name, 'shortlist-note'))
    fireEvent.change(by('shortlist-note-input'), { target: { value: text } })
    await tap(by('shortlist-note-save'))
  }

  it('says whose it is and who reads it, and shows on the card once it is saved', async () => {
    show([student('a', 'Старая')])
    await tap(inCard('Имя a', 'shortlist-note'))
    const sheet = within(screen.getByRole('dialog', { name: 'Имя a' }))
    expect(sheet.getByText(t.noteHelper)).not.toBeNull()
    expect((by('shortlist-note-input') as HTMLTextAreaElement).value).toBe('Старая')
    fireEvent.change(by('shortlist-note-input'), { target: { value: ' Новая ' } })
    await tap(by('shortlist-note-save'))
    expect(saveShortlistNote.mock.calls).toEqual([[{ studentId: 'a', note: ' Новая ' }]])
    expect(cardOf('Имя a').textContent).toContain('Новая')
    expect(textOf(by('toast'))).toContain(ru.ui.saved)
    await waitFor(() => expect((maybe('shortlist-note-sheet') as HTMLDialogElement | null)?.open ?? false).toBe(false))
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('an empty one takes the note off the card', async () => {
    show([student('a', 'Старая')])
    await write('Имя a', '  ')
    expect(cardOf('Имя a').textContent).not.toContain('Старая')
  })

  it('too long: the words stay in the field, the reason under it', async () => {
    const error: AppError = { key: 'ui.tooLong', values: { max: String(NOTE_MAX) }, field: 'note' }
    saveShortlistNote.mockResolvedValue({ ok: false, error })
    show([student('a')])
    await write('Имя a', 'я'.repeat(NOTE_MAX + 1))
    const field = by('shortlist-note-input') as HTMLTextAreaElement
    expect([field.value.length, field.getAttribute('aria-invalid')]).toEqual([NOTE_MAX + 1, 'true'])
    expect(maybe('toast')).toBeNull()
  })

  it('signed out in another tab: nothing is sent, the words stay, and it speaks to an adult', async () => {
    session.id = null
    show([student('a')])
    await write('Имя a', 'Важное')
    expect(saveShortlistNote).not.toHaveBeenCalled()
    expect((by('shortlist-note-input') as HTMLTextAreaElement).value).toBe('Важное')
    expect(screen.getByText(t.signedOut)).not.toBeNull()
  })

  it('a student who has left the list meanwhile goes from the page as well', async () => {
    saveShortlistNote.mockResolvedValue({ ok: false, error: { key: 'errors.student_not_found' } })
    show([student('a'), student('b')])
    await write('Имя a', 'Поздно')
    expect(names()).toEqual(['Имя b'])
    expect(textOf(by('toast'))).toContain(ru.errors.student_not_found)
  })
})

describe('Back', () => {
  it('shows the list as it was left, and asks for nothing: a refresh would make the page of a student anew', async () => {
    const students = [student('a'), student('b', 'Старая'), student('c')]
    const before = show(students)
    await tap(inCard('Имя a', 'shortlist-remove'))
    await tap(inCard('Имя b', 'shortlist-note'))
    fireEvent.change(by('shortlist-note-input'), { target: { value: 'Новая' } })
    await tap(by('shortlist-note-save'))
    before.unmount()
    show(students)
    expect(names()).toEqual(['Имя b', 'Имя c'])
    expect(cardOf('Имя b').textContent).toContain('Новая')
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('knows who was taken off on their own page', () => {
    const students = [student('a'), student('b')]
    show(students).unmount()
    keepStar('b', false)
    show(students)
    expect(names()).toEqual(['Имя a'])
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('asks once for the list of now when somebody was starred in the search', () => {
    const students = [student('a')]
    show(students).unmount()
    keepStar('b', true)
    const list = show(students)
    expect(router.refresh).toHaveBeenCalledOnce()
    list.rerender(inIntl(page([student('b'), student('a')])))
    expect(names()).toEqual(['Имя b', 'Имя a'])
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('believes the list that comes with news', () => {
    const { rerender } = show([student('a'), student('b')])
    rerender(inIntl(page([student('b')])))
    expect(names()).toEqual(['Имя b'])
  })
})

describe('«Экспорт»', () => {
  it('is one button, with the whole list as its scope', async () => {
    show([student('a'), student('b')])
    expect(screen.getAllByTestId('shortlist-export')).toHaveLength(1)
    await tap(by('shortlist-export'))
    const sheet = by('export-sheet')
    expect(textOf(sheet)).toContain('2 ученика')
    expect([maybe('export-format-xlsx'), maybe('export-format-csv'), maybe('export-format-pdf')].map(Boolean)).toEqual([
      true,
      true,
      false,
    ])
  })

  it('says that a file holds the first 50 of a longer list', async () => {
    show(Array.from({ length: 51 }, (_, i) => student(`s${i}`)))
    await tap(by('shortlist-export'))
    expect(textOf(by('export-sheet'))).toContain(ru.export.shortlistLimit.replace('{n}', '50').replace(/\u00a0/g, ' '))
  })
})
