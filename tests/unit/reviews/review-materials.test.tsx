import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ReviewWork } from '@/features/reviews/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { reviewWorkOf, WORK } from './review-work'

// What there is to judge (P5-S3): rows on a phone, the open file from 1200 px. The preview itself: file-preview.test.tsx
const getWorkFileUrl = vi.fn<(input: unknown) => Promise<ActionResult<{ url: string }>>>()
vi.mock('@/features/works/actions', () => ({ getWorkFileUrl }))
const router = { refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => router }))
const { ReviewMaterials } = await import('@/features/reviews/components/review-materials')

const FILES = [
  { id: 'f-1', name: 'Отчёт_итоговый вариант.pdf', kind: 'pdf', sizeLabel: '1 МБ', thumbUrl: null },
  { id: 'f-2', name: 'Таблица.xlsx', kind: 'office', sizeLabel: '20 кБ', thumbUrl: null },
] as unknown as ReviewWork['files']

const ui = (work: Partial<ReviewWork>, dirty: boolean) =>
  inIntl(
    <ToastProvider>
      <ReviewMaterials work={reviewWorkOf(work)} dirty={dirty} />
      <Toaster />
    </ToastProvider>,
  )
function show(work: Partial<ReviewWork>, { desktop = false, dirty = false } = {}) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('min-width') ? desktop : !query.includes('no-preference'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  return renderWithIntl(ui(work, dirty))
}
const press = (element: HTMLElement) => act(async () => void fireEvent.click(element))

/** jsdom lays nothing out: a text is «cut» when the test says so */
let cut = false
let measure = () => {}
beforeEach(() => {
  vi.clearAllMocks()
  cut = false
  getWorkFileUrl.mockResolvedValue({ ok: false, error: { key: 'errors.work_not_found' } })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        measure = callback
      }
      observe = () => measure()
      unobserve = () => {}
      disconnect = () => {}
    },
  )
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => (cut ? 300 : 100))
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ReviewMaterials', () => {
  it('lists the files under their own names on a phone; from 1200 px they are tabs over the open one', async () => {
    const { unmount } = show({ files: FILES })
    expect(screen.getAllByTestId('review-file').map((row) => row.textContent)).toEqual([
      expect.stringContaining('Отчёт_итоговый вариант.pdf'),
      expect.stringContaining('Таблица.xlsx'),
    ])
    expect(screen.getByTestId('review-materials').tabIndex).toBe(-1)
    unmount()

    show({ files: FILES }, { desktop: true })
    const files = within(await screen.findByRole('radiogroup', { name: ru.projects.files.title }))
    expect(files.getByRole('radio', { name: 'Отчёт_итоговый вариант.pdf' })).toBe(
      screen.getAllByTestId('review-file')[0],
    )
    files.getByRole('radio', { name: 'Таблица.xlsx' })
    expect(screen.getByTestId('review-materials').tabIndex).toBe(0) // it scrolls on its own: also with the arrow keys
  })

  it('asks for the address of a file only when it is opened, and reads the page again when it is gone', async () => {
    const { rerender } = show({ files: FILES })
    expect(getWorkFileUrl).not.toHaveBeenCalled()
    await press(screen.getAllByTestId('review-file')[0]!.querySelector('button')!)
    await waitFor(() => expect(getWorkFileUrl).toHaveBeenCalledWith({ workId: WORK, fileId: 'f-1', download: false }))
    await waitFor(() => expect(router.refresh).toHaveBeenCalled())

    // With a comment typed the page stays as it is: read again, it might answer that there is no such work
    router.refresh.mockClear()
    rerender(ui({ files: FILES }, true))
    await press(screen.getAllByTestId('review-file')[1]!.querySelector('button')!)
    expect(getWorkFileUrl).toHaveBeenLastCalledWith({ workId: WORK, fileId: 'f-2', download: true })
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('without files and links there is only the text', () => {
    show({})
    expect(screen.queryByTestId('review-file')).toBeNull()
    expect(screen.queryByText(ru.teacher.review.files)).toBeNull()
    expect(screen.getByTestId('review-about').textContent).toBe('Кормушка считает птиц.')
  })

  it('a long text folds: «Ещё» shows all of it with its empty lines, «Свернуть» folds it again', async () => {
    cut = true
    show({ description: 'Первый абзац.\n\nВторой абзац.' })
    const about = screen.getByTestId('review-about')
    expect(about.textContent).toBe('Первый абзац.\nВторой абзац.') // an empty line would be one of the five
    const more = screen.getByTestId('review-about-more')
    expect([more.textContent, more.getAttribute('aria-expanded')]).toEqual([ru.ui.more, 'false'])
    await press(more)
    expect(about.textContent).toBe('Первый абзац.\n\nВторой абзац.')
    expect([more.textContent, more.getAttribute('aria-expanded')]).toEqual([ru.teacher.review.lessText, 'true'])
    await press(more)
    expect(about.textContent).toBe('Первый абзац.\nВторой абзац.')
  })

  it('a text that fits has no such button', () => {
    show({})
    expect(screen.queryByTestId('review-about-more')).toBeNull()
  })
})
