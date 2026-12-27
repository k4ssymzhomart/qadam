import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { InboxRow, InboxSection, InboxSectionKey, TeacherInbox } from '@/features/reviews/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// /teacher for the confirmed staff (P5-S1, docs/02 §7.17). What waits for whom is decided and tested in the queries.
const decideStudent = vi.fn<(input: unknown) => Promise<ActionResult>>()
vi.mock('@/features/reviews/decide-student', () => ({ decideStudent }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/teacher',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}))
const { Inbox } = await import('@/features/reviews/components/inbox')

const t = ru.teacher
const row = (id: string, change: Partial<InboxRow> = {}): InboxRow => ({
  id,
  title: `Строка ${id}`,
  meta: 'ждёт 2 дня',
  href: `/there/${id}`,
  round: null,
  ...change,
})
const section = (key: InboxSectionKey, change: Partial<InboxSection> = {}): InboxSection => ({
  key,
  count: 1,
  longest: null,
  rows: [row(`${key}-1`, key === 'students' ? { href: null } : {})],
  allHref: `/all/${key}`,
  ...change,
})
const inboxOf = (change: Partial<TeacherInbox> = {}): TeacherInbox => ({
  sections: [],
  primary: { kind: 'create', href: '/teacher/initiatives/new' },
  students: [],
  stats: { participants: 1296, works: 40, hours: 412.5 },
  firstRun: false,
  ...change,
})
const everything = inboxOf({
  sections: [
    section('reviews', {
      count: 7,
      longest: 'Дольше всех ждёт: 6 дней',
      rows: [row('w-1', { round: 2, meta: 'Жанов Ербол · 10 класс' }), row('w-2'), row('w-3')],
    }),
    section('confirm', { count: 2, longest: 'Дольше всех ждёт: 3 дня' }),
    section('proposals'),
    section('today', {
      allHref: null,
      rows: [row('i-6', { title: 'Библиотека', places: { taken: 3, capacity: 10 } })],
    }),
    section('students', { rows: [row('s-1', { title: 'Нуров Ерасыл', href: null })] }),
    section('teachers'),
    section('reports'),
  ],
  primary: { kind: 'review', href: '/teacher/reviews/w-1' },
})

const page = (inbox: TeacherInbox, { consent = 0, isSchoolAdmin = false } = {}) => (
  <ToastProvider>
    <main>
      <Inbox inbox={inbox} consent={consent} isSchoolAdmin={isSchoolAdmin} />
    </main>
    <Toaster />
  </ToastProvider>
)
const show = (inbox: TeacherInbox, more?: { consent?: number; isSchoolAdmin?: boolean }) => {
  const view = renderWithIntl(page(inbox, more))
  return { update: (next: TeacherInbox) => view.rerender(inIntl(page(next, more))) }
}
const card = (key: InboxSectionKey) => screen.getByTestId(`inbox-section-${key}`)
const hrefs = (element: HTMLElement) =>
  [...element.querySelectorAll<HTMLAnchorElement>('a[href]')].map((link) => link.getAttribute('href'))
const ink = () => document.querySelectorAll('[data-variant="ink"]')

beforeEach(() => {
  vi.clearAllMocks()
  decideStudent.mockResolvedValue({ ok: true, data: undefined })
})

describe('Inbox', () => {
  it('names each section with its count, says who waits longest and leads to the rows and to all of them', () => {
    show(everything, { isSchoolAdmin: true })
    const keys = [...document.querySelectorAll('[data-testid^="inbox-section-"]')].map((one) =>
      one.getAttribute('data-testid'),
    )
    expect(keys).toEqual(
      ['reviews', 'confirm', 'proposals', 'today', 'students', 'teachers', 'reports'].map(
        (key) => `inbox-section-${key}`,
      ),
    )
    expect(textOf(card('reviews'))).toContain('Ждут проверки · 7')
    expect(textOf(card('reviews'))).toContain('Дольше всех ждёт: 6 дней')
    expect(textOf(card('confirm'))).toContain('Подтвердите участников · 2')
    expect(textOf(card('teachers'))).toContain('Новые учителя · 1')
    expect(textOf(card('reports'))).toContain('Жалобы · 1')
    expect(hrefs(card('confirm'))).toEqual(['/all/confirm', '/there/confirm-1'])
    expect(hrefs(card('students'))).toEqual(['/all/students'])
    // only from the second round on
    expect(textOf(document.querySelector('[data-id="w-1"]'))).toContain('Жанов Ербол · 10 класс' + 'Раунд 2')
    expect(textOf(document.querySelector('[data-id="w-2"]'))).not.toContain('Раунд')
  })

  it('shows every row once, for the phone and for the bento', () => {
    show(everything, { isSchoolAdmin: true })
    const ids = screen.getAllByTestId('inbox-row').map((one) => one.getAttribute('data-id'))
    expect(ids).toEqual(['w-1', 'w-2', 'w-3', 'confirm-1', 'proposals-1', 'i-6', 's-1', 'teachers-1', 'reports-1'])
  })

  it.each([
    ['review', t.review.start],
    ['confirm', t.inbox.ctaConfirm],
    ['create', t.inbox.ctaCreate],
  ] as const)('begins with one ink action (%s)', (kind, words) => {
    show({ ...everything, primary: { kind, href: `/begin/${kind}` } })
    expect(ink()).toHaveLength(1)
    const button = screen.getByTestId('inbox-primary')
    expect([textOf(button), button.getAttribute('href')]).toEqual([words, `/begin/${kind}`])
    expect(ink()[0]).toBe(button)
    expect(screen.queryByTestId('inbox-empty')).toBeNull()
  })

  it('marks today from the row, and shows the places of an action that has a limit', () => {
    const { update } = show(everything)
    const mark = within(card('today')).getByRole('link', { name: 'Отметить: Библиотека' })
    expect(mark.getAttribute('href')).toBe('/there/i-6')
    expect(textOf(card('today'))).toContain(ru.volunteer.feed.spots)
    expect(textOf(card('today'))).toContain('3')
    update(inboxOf({ sections: [section('today', { rows: [row('i-7')] })] }))
    expect(textOf(card('today'))).not.toContain(ru.volunteer.feed.spots)
  })

  it('nothing waits: one invitation instead of the button beside the title', () => {
    show(inboxOf())
    const empty = screen.getByTestId('inbox-empty')
    expect(textOf(empty)).toContain(t.inboxEmpty)
    expect(textOf(empty)).toContain(t.inboxEmptyBody)
    expect(within(empty).getByTestId('inbox-primary').getAttribute('href')).toBe('/teacher/initiatives/new')
    expect(ink()).toHaveLength(1)
    expect(screen.queryByTestId('teacher-first-run')).toBeNull()
  })

  it('who has not organised anything yet keeps the card of the first action, with or without rows', () => {
    const { update } = show(inboxOf({ firstRun: true }))
    const first = screen.getByTestId('teacher-first-run')
    expect(textOf(first)).toContain(t.firstRunTitle)
    expect(hrefs(first)).toEqual(['/teacher/initiatives/new'])
    expect(ink()).toHaveLength(1)
    update({ ...everything, firstRun: true })
    expect(screen.getByTestId('teacher-first-run')).not.toBeNull()
    expect(ink()).toHaveLength(1)
  })

  it('a consent that is asked for waits too: no «Всё сделано.»', () => {
    show(inboxOf(), { consent: 2, isSchoolAdmin: true })
    expect(screen.queryByTestId('inbox-empty')).toBeNull()
    const consent = screen.getByTestId('inbox-consent')
    expect(textOf(consent)).toBe(`${t.school.askingConsent} · 2`)
    expect(hrefs(consent.parentElement!)).toEqual(['/teacher/school?view=students'])
    expect(ink()).toHaveLength(1)
  })

  it('counts in the format of the reader; the page behind the numbers is for the deputy head', () => {
    show(inboxOf(), { isSchoolAdmin: true })
    const stats = screen.getByTestId('inbox-stats')
    expect(textOf(stats)).toContain(`${ru.stats.participants}1 296`)
    expect(textOf(stats)).toContain(`${ru.stats.volunteerHours}412,5`)
    expect(hrefs(stats)).toEqual(['/teacher/school?view=stats'])
  })
  it('a teacher has the numbers without the page', () => {
    show(inboxOf())
    expect(hrefs(screen.getByTestId('inbox-stats'))).toEqual([])
  })
  it('leaves the card out when the numbers did not come', () => {
    show(inboxOf({ stats: null }))
    expect(screen.queryByTestId('inbox-stats')).toBeNull()
  })
})

const pupil = (n: number) => row(`s-${n}`, { title: `Нуров ${n}`, meta: '7 класс', href: null })
const waiting = (n: number, count = n) =>
  inboxOf({
    sections: n
      ? [
          section('students', {
            count,
            allHref: null,
            rows: Array.from({ length: Math.min(n, 3) }, (_, i) => pupil(i + 1)),
          }),
        ]
      : [],
    students: Array.from({ length: n }, (_, i) => pupil(i + 1)),
  })
const press = async (button: HTMLElement) => act(async () => void fireEvent.click(button))
const inRow = (n: number, id: string, root: HTMLElement = card('students')) =>
  within(root.querySelector<HTMLElement>(`[data-id="s-${n}"]`)!).getByTestId(id)

describe('students who wait for the confirmation', () => {
  it('confirms from the row, with the name for screen readers', async () => {
    show(waiting(2))
    const button = inRow(1, 'inbox-student-confirm')
    expect(button.getAttribute('aria-label')).toBe('Подтвердить: Нуров 1')
    await press(button)
    expect(decideStudent).toHaveBeenCalledExactlyOnceWith({ userId: 's-1', verified: true })
    expect(textOf(screen.getByTestId('toast'))).toContain(t.school.studentConfirmed)
  })

  it('asks before it turns somebody away', async () => {
    show(waiting(2))
    await press(inRow(2, 'inbox-student-decline'))
    const question = screen.getByRole('dialog')
    expect(textOf(question)).toContain(t.school.notOursTitle)
    expect(textOf(question)).toContain(t.school.notOursBody)
    expect(decideStudent).not.toHaveBeenCalled()
    await press(screen.getByTestId('confirm-sheet-cancel'))
    expect(decideStudent).not.toHaveBeenCalled()
    await press(inRow(2, 'inbox-student-decline'))
    await press(screen.getByTestId('confirm-sheet-confirm'))
    expect(decideStudent).toHaveBeenCalledExactlyOnceWith({ userId: 's-2', verified: false })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('somebody was faster: the question closes and the page says it', async () => {
    decideStudent.mockResolvedValue({ ok: false, error: { key: 'admin.alreadyDecided' } })
    show(waiting(1))
    await press(inRow(1, 'inbox-student-decline'))
    await press(screen.getByTestId('confirm-sheet-confirm'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(textOf(screen.getByTestId('toast'))).toContain(ru.admin.alreadyDecided)
    expect(screen.queryByTestId('sheet-message')).toBeNull()
  })

  it('another failure stays in the question, to try again', async () => {
    decideStudent.mockResolvedValue({ ok: false, error: { key: 'errors.generic' } })
    show(waiting(1))
    await press(inRow(1, 'inbox-student-decline'))
    await press(screen.getByTestId('confirm-sheet-confirm'))
    expect(textOf(within(screen.getByRole('dialog')).getByTestId('sheet-message'))).toContain(ru.errors.generic)
  })

  it('«Все» opens all of them for a teacher without the school page, only when more wait than are shown', async () => {
    const { update } = show(waiting(3))
    expect(within(card('students')).queryByRole('button', { name: ru.ui.all })).toBeNull()
    update(waiting(5, 60))
    await press(within(card('students')).getByRole('button', { name: ru.ui.all }))
    const sheet = screen.getByTestId('inbox-students-sheet')
    expect(textOf(sheet.querySelector('h2'))).toBe('Ученики ждут подтверждения · 60')
    expect(within(sheet).getAllByTestId('inbox-row')).toHaveLength(5)
  })

  it('the sheet stays under the hand until the last one is answered; then the focus goes to the page', async () => {
    const { update } = show(waiting(4))
    const all = within(card('students')).getByRole('button', { name: ru.ui.all })
    act(() => all.focus())
    await press(all)
    const sheet = screen.getByTestId('inbox-students-sheet')
    await press(inRow(1, 'inbox-student-confirm', sheet))
    expect(decideStudent).toHaveBeenCalledExactlyOnceWith({ userId: 's-1', verified: true })
    update(waiting(0))
    expect(screen.queryByTestId('inbox-section-students')).toBeNull()
    expect(textOf(sheet)).toContain(t.school.queueEmpty)
    await press(within(sheet).getByRole('button', { name: ru.ui.close }))
    await waitFor(() => expect(screen.queryByTestId('inbox-students-sheet')).toBeNull())
    await waitFor(() => expect(textOf(document.activeElement)).toBe(t.inbox.title))
  })
})
