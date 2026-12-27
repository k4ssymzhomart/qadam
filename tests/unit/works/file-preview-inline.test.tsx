import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import { FilePreview } from '@/components/works/file-preview'
import type { WorkFileItem } from '@/features/works/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl } from '../render'

// docs/02 §5.7.18 and §6.8: from 1200 px a teacher reads the files beside the work. The viewer over the whole screen is in
// file-preview.test.tsx.
const t = ru.projects.files
const file = (id: string, kind: WorkFileItem['kind'], position: number): WorkFileItem => ({
  id,
  position,
  kind,
  name: `${id}.${kind === 'image' ? 'jpg' : kind}`,
  sizeLabel: '2,4 МБ',
  thumbUrl: null,
})
const files = [file('table', 'xlsx', 1), file('report', 'pdf', 2), file('one', 'image', 3), file('two', 'image', 4)]
const REFUSED = { ok: false, error: { key: 'errors.forbidden' } } as const

const getUrl = vi.fn<(id: string, download: boolean) => Promise<ActionResult<{ url: string }>>>()
const saved: string[] = []
const view = (all = files) =>
  inIntl(
    <ToastProvider>
      <FilePreview
        variant="inline"
        files={all}
        getUrl={getUrl}
        imageAlt={(n, m) => `Изображение ${n} из ${m}`}
        testId="review-file"
        className="h-96"
      />
      <Toaster />
    </ToastProvider>,
  )
const show = async (all = files, desktop = true) => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('min-width') && desktop,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  const page = render(view(all))
  if (desktop && all.length > 0) await screen.findByTestId('file-preview')
  return page
}
const tab = (id: string) => screen.getAllByTestId<HTMLInputElement>('review-file').find((one) => one.dataset.id === id)!
const choose = (id: string) => act(async () => void fireEvent.click(tab(id)))
const viewer = () => screen.getByTestId('file-preview')
const picture = () => viewer().querySelector('img')
/** The PDF is on the screen: its address has come */
const reads = (id: string) =>
  waitFor(() => expect(viewer().querySelector('iframe')?.src).toBe(`https://storage.test/${id}#navpanes=0`))

beforeEach(() => {
  saved.length = 0
  getUrl.mockReset().mockImplementation(async (id) => ({ ok: true, data: { url: `https://storage.test/${id}` } }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.href)
  })
  Object.defineProperty(navigator, 'pdfViewerEnabled', { value: true, configurable: true })
})
afterEach(() => vi.restoreAllMocks())

describe('FilePreview inline', () => {
  it('stands on the page with a tab for every file, and begins with the first one that can be read here', async () => {
    await show()
    expect(viewer().closest('dialog')).toBeNull()
    expect(screen.getByRole('region', { name: 'report.pdf' })).toBe(viewer())
    const tabs = screen.getAllByTestId<HTMLInputElement>('review-file')
    expect(tabs.map((one) => [one.dataset.id, one.type, one.checked])).toEqual([
      ['table', 'radio', false],
      ['report', 'radio', true],
      ['one', 'radio', false],
      ['two', 'radio', false],
    ])
    expect(screen.getByRole('radiogroup', { name: t.title })).toBeTruthy()
    await reads('report')
    expect(screen.queryByTestId('file-preview-close')).toBeNull()
  })

  it('a picture says which one it is, and coming back to it asks for no second address', async () => {
    await show()
    await reads('report')
    await choose('two')
    expect(viewer().getAttribute('aria-label')).toBe('two.jpg')
    expect(screen.getByTestId('file-preview-position').textContent).toBe('2 из 2')
    await waitFor(() => expect(picture()?.src).toBe('https://storage.test/two'))
    expect(picture()!.alt).toBe('Изображение 2 из 2')
    await choose('one')
    await choose('two')
    expect(getUrl.mock.calls.map(([id]) => id)).toEqual(['report', 'two', 'one'])
  })

  it('an office file is not opened but saved, and only when somebody asks for it', async () => {
    await show()
    await reads('report')
    await choose('table')
    expect(getUrl).toHaveBeenCalledTimes(1)
    expect(viewer().querySelector('iframe, img[src*="storage"]')).toBeNull()
    await act(async () => void fireEvent.click(screen.getByTestId('file-preview-download')))
    expect(getUrl).toHaveBeenLastCalledWith('table', true)
    expect(saved).toEqual(['https://storage.test/table'])
  })

  it('a refusal is said in its place, with a second try', async () => {
    getUrl.mockResolvedValueOnce(REFUSED)
    await show()
    expect((await within(viewer()).findByText(t.previewFailed)).getAttribute('role')).toBe('alert')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: ru.ui.retry })))
    await reads('report')
  })

  it('one file needs no tabs, and no files need no viewer', async () => {
    const { unmount } = await show([files[1]!])
    expect(screen.queryByTestId('review-file')).toBeNull()
    expect(viewer()).toBeTruthy()
    unmount()
    await show([])
    expect(screen.queryByTestId('file-preview')).toBeNull()
  })

  it('goes on with the first file when the open one has left the work', async () => {
    const { rerender } = await show()
    await choose('one')
    rerender(view(files.filter(({ id }) => id !== 'one')))
    expect(viewer().getAttribute('aria-label')).toBe('report.pdf')
    expect(tab('report').checked).toBe(true)
  })

  it('on a phone it asks for nothing: there the files open over the whole screen', async () => {
    await show(files, false)
    await act(async () => {})
    expect(getUrl).not.toHaveBeenCalled()
    expect(screen.queryByTestId('file-preview')).toBeNull()
  })
})
