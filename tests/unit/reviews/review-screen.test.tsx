import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ReviewSaved, ReviewWork } from '@/features/reviews/types'
import type { ActionResult, AppError } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'
import { ME, signedInClient } from '../works/work-form'
import { NEXT, reviewWorkOf, VERSION, WORK } from './review-work'

// /teacher/reviews/[workId] (P5-S3, S4, S6; §6.2.3, docs/02 §7.18). The panel has tests of its own; here: what the page
// shows in which state, what becomes of a decision, and every way from one work to the next.
const reviewWork = vi.fn<(input: Record<string, unknown>) => Promise<ActionResult<ReviewSaved>>>()
vi.mock('@/features/reviews/actions', () => ({ reviewWork }))
const showWorkAgain = vi.fn<(input: unknown) => Promise<ActionResult>>()
vi.mock('@/features/reports/actions', () => ({ showWorkAgain }))
vi.mock('@/features/works/actions', () => ({ getWorkFileUrl: vi.fn() }))
let signedIn = true
vi.mock('@/lib/supabase/client', () => ({
  createClient: () =>
    signedIn
      ? signedInClient().createClient()
      : { auth: { getSession: async () => ({ data: { session: null }, error: null }) } },
}))
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => `/teacher/reviews/${WORK}`,
}))
// There is no router of Next here to follow a link: only what a page does before that
type LinkProps = ComponentProps<'a'> & { prefetch?: boolean; onNavigate?: (event: { preventDefault(): void }) => void }
vi.mock('next/link', () => ({
  default: ({ onNavigate, prefetch, onClick, ...rest }: LinkProps) => (
    <a
      {...rest}
      data-prefetch={prefetch}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        event.preventDefault()
        onNavigate?.({ preventDefault: () => {} })
      }}
    />
  ),
}))
const { ReviewScreen } = await import('@/features/reviews/components/review-screen')

const t = ru.teacher.review
const QUEUE = [WORK, NEXT].map((id, i) => ({
  id,
  title: `Работа ${i + 1}`,
  who: 'Жанов Ербол · 10 класс',
  when: 'ждёт 2 дня',
  round: i + 1,
}))
const SAVED: ActionResult<ReviewSaved> = {
  ok: true,
  data: { status: 'reviewed', certificates: 0, nextWorkId: NEXT },
}
const refused = (error: AppError) => reviewWork.mockResolvedValueOnce({ ok: false, error })

type Props = Partial<Omit<ComponentProps<typeof ReviewScreen>, 'work'>>
const page = (work: Partial<ReviewWork>, props: Props) => (
  <ToastProvider>
    <ReviewScreen work={reviewWorkOf(work)} queue={QUEUE} viewerId={ME} canModerate={false} {...props} />
    <a href="/teacher">rail</a>
    <Toaster />
  </ToastProvider>
)
/** A phone, or a desktop, where the panel stands beside the work */
function show(work: Partial<ReviewWork> = {}, { desktop = false, ...props }: Props & { desktop?: boolean } = {}) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('min-width') ? desktop : !query.includes('no-preference'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  const { rerender } = renderWithIntl(page(work, props))
  /** The page as the server answers after an action */
  return {
    refresh: (next: Partial<ReviewWork>, more: Props = {}) => rerender(inIntl(page(next, { ...props, ...more }))),
  }
}
const press = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const at = (id: string) => screen.getByTestId(id)
const has = (id: string) => screen.queryByTestId(id) !== null
const none = (...ids: string[]) => expect(ids.filter(has)).toEqual([])
const write = (text: string) =>
  act(async () => void fireEvent.change(at('review-comment'), { target: { value: text } }))
const key = (init: KeyboardEventInit, target: Element = document.body) =>
  act(async () => void fireEvent.keyDown(target, init))
/** «На доработку» with a comment, sent */
async function sendBack(comment = 'Добавь выводы') {
  await press(at('review-return'))
  await write(comment)
  await press(at('review-submit'))
}
/** `release` goes back in history first; jsdom answers in a later task */
const settled = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))))

beforeEach(() => {
  vi.clearAllMocks()
  signedIn = true
  reviewWork.mockResolvedValue(SAVED)
  showWorkAgain.mockResolvedValue({ ok: true, data: undefined })
  window.history.replaceState({}, '', `/teacher/reviews/${WORK}`)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('a review: what is on the page', () => {
  it('says whose work it is, since when it waits, the state and the round', () => {
    show()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Умная кормушка')
    expect(textOf(at('review-author'))).toBe('Жанов Ербол, 10 классОтправлено 24 дек.')
    expect(at('review-status').textContent).toBe(ru.projects.status.submitted)
    expect(at('review-round').textContent).toBe('Раунд 1')
    none('review-past', 'review-timeline', 'review-asked', 'review-notice-discuss', 'review-next')
  })

  it('names a team and everybody in it (G4), and whom the student has asked', () => {
    show({
      team: {
        name: 'Smart Astana',
        members: [
          { name: 'Жанов Ербол', grade: '10 класс' },
          { name: 'Нур Асель', grade: null },
        ],
      },
      askedReviewer: 'Елена П.',
    })
    expect(textOf(at('review-author'))).toContain('Smart Astana')
    expect(textOf(at('review-author'))).toContain('Жанов Ербол, 10 класс · Нур Асель')
    expect(textOf(at('review-asked'))).toContain('Елена П.')
  })

  it('has the two buttons of its state and no others', () => {
    const buttons = () =>
      ['review-return', 'review-accept', 'review-reopen', 'review-record-defence'].filter((id) => has(id))
    const inState = (work: Partial<ReviewWork>) => {
      cleanup()
      show(work)
      return buttons()
    }
    expect(inState({})).toEqual(['review-return', 'review-accept'])
    expect(inState({ status: 'reviewed' })).toEqual(['review-reopen', 'review-record-defence'])
    expect(inState({ status: 'reviewed', defendedOn: '20 дек.' })).toEqual(['review-reopen'])
    expect(textOf(at('review-defended'))).toBe('Защищено · 20 дек.')
    expect(inState({ status: 'needs_revision' })).toEqual([])
    expect(screen.getByText(t.withStudent)).toBeDefined()
  })

  it('from the fourth round on it suggests a talk, as long as there is something to decide', () => {
    const { refresh } = show({ round: 4 })
    expect(textOf(at('review-notice-discuss'))).toContain(t.discuss)
    refresh({ round: 4, status: 'reviewed' })
    none('review-notice-discuss')
  })

  it('shows the rounds newest first; the older words wait behind their line, so the panel stays near', async () => {
    const round = (date: string, comment: string | null) => ({
      decision: 'needs_revision' as const,
      mark: null,
      comment,
      reviewer: 'Елена П.',
      date,
    })
    const { refresh } = show({ round: 3, history: [round('20 дек.', 'Новое'), round('10 дек.', 'Старое')] })
    const [last, older] = screen.getAllByTestId('review-past')
    expect(textOf(last)).toBe('Прошлый отзыв · 20 дек.Нужна доработка · Елена П.Новое')
    expect(older!.querySelector('details')?.open ?? older!.closest('details')?.open).toBe(false)
    expect(textOf(older)).toContain('10 дек.')

    // Decided: the first one is the answer that holds, with its mark
    refresh({ status: 'reviewed', history: [{ ...round('26 дек.', null), decision: 'reviewed', mark: 5 }] })
    expect(textOf(at('review-past'))).toBe('Отзыв учителя · 26 дек.Проверено · Оценка 5 · Елена П.')
  })

  it('opens links of students in a tab of their own, without a word about where they come from', () => {
    show({ links: [{ url: 'https://github.com/eco/water', label: 'github.com', kind: 'repo' }] })
    const link = within(at('review-link')).getByRole('link')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc')
  })
})

describe('a review: the decision', () => {
  it('sends the version that was read; afterwards the page shows the new state and the way to the next work', async () => {
    const { refresh } = show()
    at('review-return').focus()
    await sendBack()
    expect(reviewWork).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        workId: WORK,
        version: VERSION,
        expected: 'submitted',
        decision: 'needs_revision',
        comment: 'Добавь выводы',
      }),
    )
    none('review-panel')
    expect(textOf(at('toast'))).toContain(ru.ui.saved)
    refresh({ status: 'needs_revision' }, { queue: [QUEUE[1]!] })
    none('review-return', 'review-accept')
    expect(at('review-status').textContent).toBe(ru.projects.status.needs_revision)
    expect(at('review-next').getAttribute('href')).toBe(`/teacher/reviews/${NEXT}`)
    expect(document.activeElement).toBe(at('review-next')) // the pressed button is gone
    // Nothing is left to ask about
    await press(at('review-next'))
    await settled()
    none('review-discard')
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/teacher/reviews/${NEXT}`)
  })

  it('a tap on «Следующая работа» while the sheet is still leaving: what was saved is no question any more', async () => {
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(() => {}) // a browser says so some milliseconds later
    show()
    await sendBack()
    expect(has('review-panel')).toBe(true)
    await press(at('review-next'))
    await settled()
    none('review-discard')
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/teacher/reviews/${NEXT}`)
  })

  it.each([
    ['a phone', false],
    ['a desktop', true],
  ])('%s: the answer is here before the new page, and nothing old is left to press meanwhile', async (_, desktop) => {
    // While the work was read, a colleague has taken the one that was next
    const other = '50000000-0000-4000-a000-000000000003'
    reviewWork.mockResolvedValue({ ok: true, data: { ...SAVED.data, nextWorkId: other } })
    const { refresh } = show({}, { desktop })
    if (!desktop) await press(at('review-accept'))
    await press(at('review-mark-4'))
    await press(at('review-submit'))
    none('review-panel', 'review-return', 'review-accept')
    const link = at('review-next').closest('a')!
    expect(link.getAttribute('href')).toBe(`/teacher/reviews/${other}`)
    expect(document.activeElement).toBe(link)

    refresh({ status: 'reviewed' })
    expect(document.activeElement).toBe(link)
    expect(link.isConnected).toBe(true)
    expect(link.getAttribute('href')).toBe(`/teacher/reviews/${NEXT}`)
    await press(at('review-record-defence'))
    await press(at('review-submit'))
    none('review-panel', 'review-reopen', 'review-record-defence')

    refresh({ status: 'reviewed', defendedOn: '27 дек. 2026 г.' })
    expect(has('review-reopen')).toBe(true)
    expect(at('review-next').getAttribute('href')).toBe(`/teacher/reviews/${NEXT}`)
  })

  it('was the last one: no way on, and the title takes the focus', async () => {
    reviewWork.mockResolvedValue({ ok: true, data: { ...SAVED.data, nextWorkId: null } })
    const { refresh } = show({ nextId: null })
    await sendBack()
    none('review-next')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
    refresh({ status: 'needs_revision', nextId: null }, { queue: [] })
    none('review-next')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  })

  it.each([
    [{ key: 'teacher.review.alreadyDone', values: { name: 'Айгерим' } }, 'Работа уже проверена: Айгерим.'],
    [{ key: 'teacher.initiatives.decided' }, ru.teacher.initiatives.decided],
  ])('a colleague was faster: read only, and the comment stands in the notice', async (error, words) => {
    refused(error)
    const { refresh } = show()
    await sendBack('Мой комментарий')
    refresh({ status: 'reviewed' })
    none('review-panel', 'review-return', 'review-accept', 'review-reopen', 'review-record-defence', 'toast')
    expect(textOf(at('review-notice-decided'))).toContain(words)
    expect(at('review-not-sent').textContent).toBe('Мой комментарий')
    expect(document.activeElement).toContain(at('review-notice-decided'))
    // It has been said that the words went nowhere: leaving asks nothing
    await press(at('review-next'))
    await settled()
    none('review-discard')
    expect(router.replace).toHaveBeenCalledWith(`/teacher/reviews/${NEXT}`)
  })

  it('the student has taken it back: what was open stays to be read, without a state and without the queue row', async () => {
    refused({ key: 'teacher.review.withdrawn' })
    show({}, { desktop: true })
    await press(at('review-decision-needs_revision'))
    await write('Мой комментарий')
    await press(at('review-submit'))
    expect(textOf(at('review-notice-withdrawn'))).toContain(t.withdrawn)
    expect(at('review-not-sent').textContent).toBe('Мой комментарий')
    none('review-panel', 'review-status', 'review-round')
    expect(screen.getAllByTestId('review-queue-item').map((el) => el.getAttribute('data-id'))).toEqual([NEXT])
  })

  it('a new version has come: it is on the page, and everything filled in is still there', async () => {
    refused({ key: 'errors.work_changed' })
    const { refresh } = show()
    await sendBack('Мой комментарий')
    refresh({ title: 'Новая версия', version: 'later' })
    expect(textOf(at('review-notice-changed'))).toContain(ru.errors.work_changed)
    none('review-not-sent')
    await press(at('review-return'))
    expect((at('review-comment') as HTMLTextAreaElement).value).toBe('Мой комментарий')
    await press(at('review-submit'))
    expect(reviewWork).toHaveBeenLastCalledWith(expect.objectContaining({ version: 'later' }))
    none('review-notice-changed')
  })

  it('signed out in another tab: nothing is sent and nothing is lost', async () => {
    signedIn = false
    show()
    await sendBack('Мой комментарий')
    expect(textOf(at('review-panel'))).toContain(t.signedOut) // over an open sheet no toast could be read
    expect(reviewWork).not.toHaveBeenCalled()
    expect((at('review-comment') as HTMLTextAreaElement).value).toBe('Мой комментарий')
  })
})

describe('a review: from work to work', () => {
  it('J is the next one and K the one before, with every keyboard layout; at the ends nothing happens', async () => {
    show()
    await key({ key: 'k', code: 'KeyK' }) // it is the first
    expect(router.replace).not.toHaveBeenCalled()
    await key({ key: 'о', code: 'KeyJ' })
    await settled()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/teacher/reviews/${NEXT}`)
    cleanup()
    router.replace.mockClear()
    show({ id: NEXT })
    await key({ key: 'j', code: 'KeyJ' }) // the last
    await key({ key: 'k', code: 'KeyK' })
    await settled()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/teacher/reviews/${WORK}`)
  })

  it('J from a decided work leads to the oldest that waits, K nowhere', async () => {
    show({ status: 'reviewed' }, { queue: [QUEUE[1]!] })
    await key({ key: 'k', code: 'KeyK' })
    await key({ key: 'j', code: 'KeyJ' })
    await settled()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/teacher/reviews/${NEXT}`)
  })

  it('J and K are letters in a field, and do nothing with a modifier, in a sheet or in a menu', async () => {
    show({}, { desktop: true })
    await key({ key: 'j', code: 'KeyJ' }, at('review-comment'))
    await key({ key: 'j', code: 'KeyJ' }, at('review-submit'))
    await key({ key: 'j', code: 'KeyJ', metaKey: true })
    await key({ key: 'j', code: 'KeyJ', repeat: true })
    await press(at('review-queue-menu'))
    await key({ key: 'j', code: 'KeyJ' })
    cleanup()
    show()
    await press(at('review-accept'))
    await key({ key: 'j', code: 'KeyJ' })
    await settled()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('the queue stands beside the work with the current one marked, and leads to the others', async () => {
    show({}, { desktop: true })
    const items = screen.getAllByTestId('review-queue-item')
    expect(items.map((el) => el.getAttribute('aria-current'))).toEqual(['page', null])
    await press(items[0]!)
    await settled()
    expect(router.replace).not.toHaveBeenCalled() // here already
    await press(items[1]!)
    await settled()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/teacher/reviews/${NEXT}`)
  })

  it.each([
    ['back', () => press(screen.getByRole('button', { name: ru.ui.back }))],
    ['another work', () => press(screen.getAllByTestId('review-queue-item')[1]!)],
    ['a key', () => key({ key: 'j', code: 'KeyJ' })],
    ['a link in the rail', () => press(screen.getByRole('link', { name: 'rail' }))],
  ])('with something filled in %s asks first, and «Продолжить» keeps all of it', async (_, leave) => {
    const goBack = vi.spyOn(window.history, 'go')
    show({}, { desktop: true })
    await press(at('review-mark-4'))
    await leave()
    expect(textOf(at('review-discard'))).toContain(ru.volunteer.form.discardTitle)
    await press(at('confirm-sheet-cancel'))
    await settled()
    none('review-discard')
    expect((at('review-mark-4') as HTMLInputElement).checked).toBe(true)
    for (const way of [router.replace, router.push, goBack]) expect(way).not.toHaveBeenCalled()
  })

  it('«Выйти» goes where the teacher wanted to go', async () => {
    show({}, { desktop: true })
    await press(at('review-mark-4'))
    await press(screen.getByRole('link', { name: 'rail' }))
    await press(at('confirm-sheet-confirm'))
    await settled()
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/teacher')
  })
})

describe('a review: the arrow in the header', () => {
  const arrow = () => screen.getByRole('button', { name: ru.ui.back })
  const steps = vi.fn()
  beforeEach(() => void vi.spyOn(window.history, 'go').mockImplementation(steps))
  afterEach(() => vi.unstubAllGlobals())
  /** The pages of this tab, the review on the screen last; null: a page that keeps its address to itself */
  const cameFrom = (...paths: (string | null)[]) => {
    const entries = [...paths, `/teacher/reviews/${WORK}`].map((path) => ({
      url: path && new URL(path, window.location.origin).href,
    }))
    vi.stubGlobal('navigation', { currentEntry: { index: entries.length - 1 }, entries: () => entries })
  }

  it.each([
    ['the list with its filters', ['/teacher', '/teacher/reviews?type=project'], -1],
    ['past a review that a reload has left behind', ['/teacher/reviews?type=project', `/teacher/reviews/${NEXT}`], -2],
    ['a page without an address', [null], -1],
  ])('leads back to %s', async (_, paths, by) => {
    cameFrom(...paths)
    show()
    await press(arrow())
    expect(steps).toHaveBeenCalledExactlyOnceWith(by)
    expect(router.push).not.toHaveBeenCalled()
  })

  it.each([
    ['opened from a link', []],
    ['opened from a link and reloaded', [`/teacher/reviews/${WORK}`]],
  ])('%s there is nothing to go back to: it leads to the queue and never out of the app', async (_, paths) => {
    cameFrom(...paths)
    show()
    await press(arrow())
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/teacher/reviews')
    expect(steps).not.toHaveBeenCalled()
  })

  it.each([
    [1, 0],
    [2, 1],
  ])('a browser that only counts its pages (Safari before 26): %i pages, %i step back', async (pages, back) => {
    vi.stubGlobal('navigation', undefined)
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(pages)
    show()
    await press(arrow())
    expect(steps.mock.calls).toEqual(back ? [[-back]] : [])
    expect(router.push).toHaveBeenCalledTimes(back ? 0 : 1)
  })
})

describe('a review: a hidden work (G2)', () => {
  it('a teacher reads why; whoever moderates goes to the reports first', () => {
    const { refresh } = show({ hidden: 'reports' })
    expect(textOf(at('review-hidden'))).toContain(t.hidden.reports)
    none('review-to-reports', 'review-show-again')
    refresh({ hidden: 'reports' }, { canModerate: true })
    expect(at('review-to-reports').getAttribute('href')).toBe('/teacher/school?view=reports')
    none('review-show-again')
    refresh({ hidden: 'moderation' })
    expect(textOf(at('review-hidden'))).toContain(t.hidden.moderation)
    none('review-show-again')
  })

  it('hidden by the school: «Показать снова» asks, does it and says so; a refusal says why', async () => {
    const { refresh } = show({ hidden: 'moderation' }, { canModerate: true })
    await press(at('review-show-again'))
    expect(textOf(at('review-show-again-sheet'))).toContain(t.showAgainTitle)
    await press(at('confirm-sheet-confirm'))
    expect(showWorkAgain).toHaveBeenCalledExactlyOnceWith({ workId: WORK })
    expect(textOf(at('toast'))).toContain(t.shownAgain)
    none('review-show-again-sheet')
    refresh({ hidden: null })
    none('review-hidden')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })) // the button went with the notice

    refresh({ hidden: 'moderation' })
    showWorkAgain.mockResolvedValueOnce({ ok: false, error: { key: 'teacher.review.reportsFirst' } })
    await press(at('review-show-again'))
    await press(at('confirm-sheet-confirm'))
    expect(screen.getAllByTestId('toast').map(textOf).join()).toContain(t.reportsFirst)
  })
})
