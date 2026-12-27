import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import { WorkFiles } from '@/components/works/file-preview'
import type { WorkFileItem } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// Opening the files of a work (docs/02 §5.7.18). Fingers, zoom at a spot and the focus after closing need a real browser.
const t = ru.projects.files
const file = (id: string, kind: WorkFileItem['kind'], position: number): WorkFileItem => ({
  id,
  position,
  kind,
  name: `${id}.${kind === 'image' ? 'jpg' : kind}`,
  sizeLabel: '2,4 МБ',
  thumbUrl: null,
})
const files = [file('report', 'pdf', 1), file('one', 'image', 2), file('table', 'xlsx', 3), file('two', 'image', 4)]

let n = 0
const getUrl = vi.fn<(id: string, download: boolean) => Promise<ActionResult<{ url: string }>>>()
const refuse: ActionResult<{ url: string }> = { ok: false, error: { key: 'errors.forbidden' } }
/** Where the browser was sent to save something */
const saved: string[] = []

const press = async (element: HTMLElement) => {
  element.focus()
  await act(async () => void fireEvent.click(element))
}
const button = (name: string) => screen.getByRole('button', { name })
const openFile = async (name: string) => {
  await press(button(t.open.replace('{name}', name)))
  return screen.findByTestId('file-preview')
}
const picture = () => screen.getByTestId('file-preview').querySelector('img')
const load = () => {
  Object.defineProperties(picture()!, { naturalWidth: { value: 1920 }, naturalHeight: { value: 1080 } })
  fireEvent.load(picture()!)
}
const hasPdfViewer = (value: boolean) =>
  Object.defineProperty(navigator, 'pdfViewerEnabled', { value, configurable: true })

beforeEach(() => {
  n = 0
  saved.length = 0
  getUrl
    .mockReset()
    .mockImplementation(async (id) => ({ ok: true, data: { url: `https://storage.test/${id}?${++n}` } }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.href)
  })
  hasPdfViewer(true)
  Element.prototype.scrollBy = vi.fn() // not in jsdom
  renderWithIntl(
    <ToastProvider>
      <WorkFiles
        files={files}
        getUrl={getUrl}
        imageAlt={(at, all) => `Изображение ${at} из ${all}`}
        testId="work-file-row"
      />
      <Toaster />
    </ToastProvider>,
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('WorkFiles', () => {
  it('lists the files and asks for no link before somebody wants one', () => {
    expect(screen.getAllByTestId('work-file-row').map((row) => row.dataset.id)).toEqual(files.map(({ id }) => id))
    expect(getUrl).not.toHaveBeenCalled()
  })

  it('saves an office file instead of showing it', async () => {
    await press(button(t.downloadNamed.replace('{name}', 'table.xlsx')))
    expect(getUrl.mock.calls).toEqual([['table', true]])
    expect(saved).toEqual(['https://storage.test/table?1'])
    expect(screen.queryByTestId('file-preview')).toBeNull()
  })

  it('says when that is refused', async () => {
    getUrl.mockResolvedValue(refuse)
    await press(button(t.downloadNamed.replace('{name}', 'table.xlsx')))
    expect(saved).toEqual([])
    expect(screen.getByText(ru.errors.forbidden)).not.toBeNull()
  })
})

describe('a PDF', () => {
  it('stands in a frame with its name, and can always be opened whole', async () => {
    const dialog = await openFile('report.pdf')
    expect(dialog.getAttribute('aria-label')).toBe('report.pdf')
    expect(document.activeElement).toBe(screen.getByTestId('file-preview-close'))
    const frame = await within(dialog).findByTitle('report.pdf')
    expect(frame.getAttribute('src')).toBe('https://storage.test/report?1#navpanes=0') // the page itself, without Chrome's column of small ones
    const link = screen.getByTestId('file-preview-new-tab')
    expect(textOf(link)).toContain(t.openNewTab)
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual([
      'https://storage.test/report?1',
      '_blank',
      'noopener noreferrer',
    ])
    expect(screen.queryByTestId('file-preview-position')).toBeNull()
  })

  it('is only a button where the browser cannot show one inside a page', async () => {
    hasPdfViewer(false)
    const dialog = await openFile('report.pdf')
    expect(dialog.querySelector('iframe')).toBeNull()
    expect(screen.getByTestId('file-preview-new-tab')).not.toBeNull()
  })

  it('gets a new link for the button before the old one runs out; the frame keeps its own', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const dialog = await openFile('report.pdf')
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000))
    expect(screen.getByTestId('file-preview-new-tab').getAttribute('href')).toBe('https://storage.test/report?2')
    expect(dialog.querySelector('iframe')!.getAttribute('src')).toBe('https://storage.test/report?1#navpanes=0')
  })
})

describe('the pictures', () => {
  it('follow each other, by button and by arrow key, and go round', async () => {
    await openFile('one.jpg')
    load()
    const position = () => textOf(screen.getByTestId('file-preview-position'))
    expect([picture()!.alt, position()]).toEqual(['Изображение 1 из 2', '1 из 2'])
    await press(button(t.next))
    expect([picture()!.alt, position()]).toEqual(['Изображение 2 из 2', '2 из 2'])
    await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' }))
    expect(position()).toBe('1 из 2')
    await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' }))
    expect(position()).toBe('2 из 2')
    expect(getUrl.mock.calls).toEqual([
      ['one', false],
      ['two', false],
    ]) // the way back needs no new link
  })

  it('get a fresh link when the old one has run out, and on every visit', async () => {
    await openFile('one.jpg')
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 9 * 60_000)
    await press(button(t.next))
    await press(button(t.prev))
    expect(getUrl.mock.calls.map(([id]) => id)).toEqual(['one', 'two', 'one'])
    await press(screen.getByTestId('file-preview-close'))
    expect(screen.queryByTestId('file-preview')).toBeNull()
    await openFile('one.jpg')
    expect(getUrl).toHaveBeenCalledTimes(4)
  })

  it('grow up to four times once they are there; the next one starts small', async () => {
    const dialog = await openFile('one.jpg')
    const zoom = () => dialog.querySelector('[data-zoom]')!.getAttribute('data-zoom')
    const off = (name: string) => button(name).getAttribute('aria-disabled')
    expect([off(t.zoomIn), off(t.zoomOut)]).toEqual(['true', 'true'])
    load()
    expect([off(t.zoomIn), off(t.zoomOut)]).toEqual(['false', 'true'])
    await press(button(t.zoomIn))
    await press(button(t.zoomIn))
    expect([zoom(), off(t.zoomIn)]).toEqual(['4', 'true'])
    await press(button(t.zoomOut))
    expect(zoom()).toBe('2')
    await press(button(t.next))
    expect(zoom()).toBe('1')
  })

  it('say when they cannot be shown, and try again', async () => {
    getUrl.mockResolvedValueOnce(refuse)
    await openFile('one.jpg')
    expect((await screen.findByText(t.previewFailed)).getAttribute('role')).toBe('alert')
    await press(button(ru.ui.retry))
    expect(document.activeElement).toBe(screen.getByTestId('file-preview-close'))
    expect(screen.queryByText(t.previewFailed)).toBeNull()

    fireEvent.error(picture()!) // a link that Storage does not know any more
    expect(screen.getByText(t.previewFailed)).not.toBeNull()
    await press(button(ru.ui.retry))
    load()
    expect(screen.queryByText(t.previewFailed)).toBeNull()
    expect(getUrl).toHaveBeenCalledTimes(3)
  })

  it('are saved from here as well, and Esc closes', async () => {
    const dialog = await openFile('two.jpg')
    await press(screen.getByTestId('file-preview-download'))
    expect(getUrl).toHaveBeenLastCalledWith('two', true)
    expect(saved).toEqual(['https://storage.test/two?2'])
    await act(async () => void fireEvent(dialog, new Event('cancel', { cancelable: true })))
    expect(screen.queryByTestId('file-preview')).toBeNull()
  })
})
