import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import { ExportSheet, type ExportSheetProps } from '@/features/export/components/export-sheet'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

const { downloadExport } = vi.hoisted(() => ({
  downloadExport: vi.fn<(url: string, signal: AbortSignal) => Promise<ActionResult>>(),
}))
vi.mock('@/features/export/download', () => ({ downloadExport }))

const t = ru.export
const by = (id: string) => screen.getByTestId(id)
const gone = (id: string) => screen.queryByTestId(id) === null
const press = async (id: string) => {
  fireEvent.click(by(id))
  await act(async () => {})
}
const isOpen = () => (by('export-sheet') as HTMLDialogElement).open
const asked = () => downloadExport.mock.calls.map(([url]) => url)
/** An answer that comes when the test says so */
function later() {
  let answer!: (result: ActionResult) => Promise<void>
  downloadExport.mockImplementationOnce(
    () => new Promise((done) => (answer = (result) => act(async () => done(result)))),
  )
  return { answer: (result: ActionResult) => answer(result) }
}
const OK: ActionResult = { ok: true, data: undefined }
const no = (key: string): ActionResult => ({ ok: false, error: { key } })

const closed = vi.fn()
function Page(props: Partial<ExportSheetProps>) {
  const [open, setOpen] = useState(false)
  return (
    <ToastProvider>
      <div data-testid="menu">
        <button type="button" data-testid="open" onClick={() => setOpen(true)} />
        <ExportSheet
          open={open}
          onClose={() => setOpen(false)}
          onAfterClose={closed}
          scope="Шортлист — 12 учеников"
          formats={[
            { value: 'xlsx', url: '/api/export/shortlist?format=xlsx' },
            { value: 'csv', url: '/api/export/shortlist?format=csv' },
          ]}
          {...props}
        />
      </div>
      <Toaster />
    </ToastProvider>
  )
}
beforeEach(() => {
  vi.clearAllMocks()
  downloadExport.mockResolvedValue(OK)
})
const opened = async (props: Partial<ExportSheetProps> = {}) => {
  renderWithIntl(<Page {...props} />)
  expect(gone('export-sheet')).toBe(true) // nor its picture is loaded before
  await press('open')
}

describe('ExportSheet (docs/02 §7.23)', () => {
  it('says what the file holds, and offers the formats with a word on each, the first one chosen', async () => {
    await opened()
    expect(isOpen()).toBe(true)
    expect(by('menu').contains(by('export-sheet'))).toBe(false)
    expect(screen.getByRole('dialog', { name: t.title }).textContent).toContain('Шортлист — 12 учеников')
    const formats = within(screen.getByRole('group', { name: t.format })).getAllByRole('radio')
    expect(formats.map((one) => (one as HTMLInputElement).checked)).toEqual([true, false])
    expect(screen.getByRole('radio', { name: `XLSX ${t.hint.xlsx}` })).toBe(formats[0])
    expect(screen.getByRole('radio', { name: `CSV ${t.hint.csv}` })).toBe(formats[1])
    expect(document.activeElement).toBe(formats[0])
  })

  it('tells a committee, and only a committee, that every export is written down', async () => {
    await opened()
    expect(screen.queryByText(t.footnote)).toBeNull()
  })
  it('… which asks for it', async () => {
    await opened({ footnote: true })
    expect(screen.getByText(t.footnote)).not.toBeNull()
  })

  it('fetches the chosen format, then closes and says so on the page', async () => {
    await opened()
    await press('export-format-csv')
    await press('export-download')
    expect(asked()).toEqual(['/api/export/shortlist?format=csv'])
    await waitFor(() => expect(isOpen()).toBe(false))
    expect(by('export-sheet').contains(screen.getByText(t.done))).toBe(false)
    expect(closed).toHaveBeenCalledOnce()
  })

  it('prepares one file at a time and says so meanwhile', async () => {
    await opened()
    const file = later()
    await press('export-download')
    expect(by('export-preparing').textContent).toBe(t.preparing)
    expect(by('export-preparing').closest('[role="status"]')).not.toBeNull()
    expect(by('export-download').getAttribute('aria-disabled')).toBe('true')
    await press('export-download')
    expect(asked()).toHaveLength(1)
    await file.answer(OK)
    await waitFor(() => expect(isOpen()).toBe(false))
    expect(gone('export-preparing')).toBe(true)
  })

  it('says why there is no file, and tries the chosen format again', async () => {
    await opened()
    await press('export-format-csv')
    downloadExport.mockResolvedValueOnce(no('errors.rate_limited'))
    await press('export-download')
    expect(by('export-error').getAttribute('role')).toBe('alert')
    expect(by('export-error').textContent).toBe(`${t.failed}${ru.errors.rate_limited}${ru.ui.retry}`)
    expect(isOpen()).toBe(true)
    const file = later()
    by('export-retry').focus()
    await press('export-retry')
    expect(gone('export-error')).toBe(true)
    expect(document.activeElement).toBe(by('export-download')) // «Повторить» is gone; the keyboard is not
    expect(asked()).toEqual(['/api/export/shortlist?format=csv', '/api/export/shortlist?format=csv'])
    await file.answer(OK)
    await waitFor(() => expect(isOpen()).toBe(false))
    expect(screen.getByText(t.done)).not.toBeNull()
  })

  it('does not say the same twice', async () => {
    await opened()
    downloadExport.mockResolvedValueOnce(no('errors.load'))
    await press('export-download')
    expect(by('export-error').textContent).toBe(`${t.failed}${ru.ui.retry}`)
  })

  it.each([
    ['«Отмена»', () => press('export-cancel'), no('errors.load')],
    // The last byte came just before
    ['Esc', async () => void fireEvent(by('export-sheet'), new Event('cancel', { cancelable: true })), OK],
  ])('stops the file when it closes: %s', async (_how, close, answer) => {
    await opened()
    const file = later()
    await press('export-download')
    const signal = downloadExport.mock.calls[0]![1]
    expect(signal.aborted).toBe(false)
    await close()
    expect(signal.aborted).toBe(true)
    await waitFor(() => expect(isOpen()).toBe(false))
    await file.answer(answer)
    expect(gone('export-error')).toBe(true)
    expect(screen.queryByText(t.done)).toBeNull()
  })

  it('starts afresh each time it opens', async () => {
    await opened()
    await press('export-format-csv')
    downloadExport.mockResolvedValueOnce(no('errors.offline'))
    await press('export-download')
    expect(gone('export-error')).toBe(false)
    await press('export-cancel')
    await waitFor(() => expect(isOpen()).toBe(false))
    await press('open')
    expect(isOpen()).toBe(true)
    expect(gone('export-error')).toBe(true)
    expect((by('export-format-xlsx') as HTMLInputElement).checked).toBe(true)
    await press('export-download')
    expect(asked().at(-1)).toBe('/api/export/shortlist?format=xlsx')
  })
})
