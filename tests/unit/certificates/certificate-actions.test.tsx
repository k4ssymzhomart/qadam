import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'
import { CODE } from './views'

// What the holder does with a valid certificate (P7-S1, P7 §6, docs/02 §7.15) [F4.1]: the PDF, the link, the QR.
const refresh = vi.fn()
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), useRouter: () => ({ refresh }) }))
const getVerifyQrSvg = vi.fn<(input: unknown) => Promise<ActionResult<{ svg: string }>>>()
vi.mock('@/features/certificates/actions', () => ({ getVerifyQrSvg }))
const { CertificateActions } = await import('@/components/certificates/certificate-actions')

const t = ru.certificates
const PDF = `/api/certificates/${CODE}/pdf?lang=ru`
const assign = vi.fn<(to: string) => void>()
const writeText = vi.fn<(text: string) => Promise<void>>()
const fetchPdf = vi.fn<(input: string, init: RequestInit) => Promise<Response>>()
const by = (id: string) => screen.getByTestId(id)
const maybe = (id: string) => screen.queryByTestId(id)
const press = (id: string) => act(async () => void fireEvent.click(by(id)))
const show = () =>
  renderWithIntl(
    <ToastProvider>
      <CertificateActions code={CODE} />
      <Toaster />
    </ToastProvider>,
  )
/** What the browser believes about its connection */
const network = (onLine: boolean) =>
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', onLine, clipboard: { writeText } })
const answers = (status: number) => fetchPdf.mockResolvedValue(new Response(null, { status }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('location', Object.assign(new URL('https://qadam.test/me/certificates'), { assign }))
  vi.stubGlobal('fetch', fetchPdf)
  network(true)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the PDF', () => {
  it('is a link of its own, so that it also opens in a new tab', () => {
    show()
    expect(by('certificate-pdf').getAttribute('href')).toBe(PDF)
    const open = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true })
    // jsdom follows no link; whether we keep the browser from it is all there is to see
    fireEvent(by('certificate-pdf'), open)
    expect(open.defaultPrevented).toBe(false)
    expect(fetchPdf).not.toHaveBeenCalled()
  })

  it('is asked for first, and opens in this tab once it is there; a second tap asks for nothing', async () => {
    let answer: (response: Response) => void = () => {}
    fetchPdf.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    show()
    await press('certificate-pdf')
    await press('certificate-pdf')
    expect(fetchPdf.mock.calls.map(([url, { method }]) => [url, method])).toEqual([[PDF, 'HEAD']])
    expect([by('certificate-pdf').textContent, by('certificate-pdf').getAttribute('aria-disabled')]).toEqual([
      ru.export.preparing,
      'true',
    ])
    expect(screen.getAllByRole('status').map(textOf)).toContain(ru.export.preparing)
    expect(assign).not.toHaveBeenCalled()
    await act(async () => answer(new Response(null, { status: 200 })))
    expect(assign.mock.calls).toEqual([[PDF]])
    expect(maybe('export-error')).toBeNull()
  })

  it('a browser that saves the file and stays here gets its button back', async () => {
    vi.useFakeTimers()
    answers(200)
    show()
    await press('certificate-pdf')
    expect(by('certificate-pdf').textContent).toBe(ru.export.preparing)
    await act(async () => vi.advanceTimersByTime(4000))
    expect([by('certificate-pdf').textContent, by('certificate-pdf').hasAttribute('aria-disabled')]).toEqual([
      t.download,
      false,
    ])
  })

  it('«назад» to a page that the browser has kept: the button is ready again', async () => {
    answers(200)
    show()
    await press('certificate-pdf')
    await act(async () => void window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })))
    expect(by('certificate-pdf').textContent).toBe(t.download)
    await press('certificate-pdf')
    expect(assign).toHaveBeenCalledTimes(2)
  })

  it('signed out in the meantime: the address itself leads through the login to the file', async () => {
    answers(401)
    show()
    await press('certificate-pdf')
    expect(assign.mock.calls).toEqual([[PDF]])
  })

  it('revoked in the meantime: the page is read again, and no white page opens', async () => {
    answers(410)
    show()
    await press('certificate-pdf')
    expect(refresh).toHaveBeenCalledOnce()
    expect([assign.mock.calls.length, maybe('export-error')]).toEqual([0, null])
    expect(by('certificate-pdf').textContent).toBe(t.download)
  })

  it.each([
    ['the server cannot draw it now', 503, ru.errors.pdf_unavailable],
    ['the server fails', 500, null],
    ['it is not theirs', 404, null],
  ])('%s: the page stays and says so, and «Повторить» asks once more', async (_, status, reason) => {
    answers(status)
    show()
    await press('certificate-pdf')
    expect(assign).not.toHaveBeenCalled()
    const problem = by('export-error')
    expect(problem.textContent).toContain(ru.export.failed)
    if (reason) expect(problem.textContent).toContain(reason)
    answers(200)
    await press('export-retry')
    expect(maybe('export-error')).toBeNull()
    expect(document.activeElement).toBe(by('certificate-pdf'))
    expect(assign.mock.calls).toEqual([[PDF]])
  })

  it.each([
    [true, null],
    [false, ru.errors.offline],
  ])('no answer (the phone says it is online: %s)', async (online, reason) => {
    network(online)
    fetchPdf.mockRejectedValue(new TypeError('Load failed'))
    show()
    await press('certificate-pdf')
    expect(by('export-error').textContent).toContain(ru.export.failed)
    if (reason) expect(by('export-error').textContent).toContain(reason)
    expect(assign).not.toHaveBeenCalled()
  })

  it('the sheet is closed before the file is there: nothing opens any more', async () => {
    let answer: (response: Response) => void = () => {}
    fetchPdf.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { unmount } = show()
    await press('certificate-pdf')
    unmount()
    expect(fetchPdf.mock.calls[0]![1].signal!.aborted).toBe(true)
    await act(async () => answer(new Response(null, { status: 200 })))
    expect(assign).not.toHaveBeenCalled()
  })
})

describe('the PDF in the app on the home screen of an iPhone, where a file in this tab leaves no way back', () => {
  const share = vi.fn<(data: ShareData) => Promise<void>>()
  const canShare = vi.fn<(data?: ShareData) => boolean>()
  const saved = vi.fn<(name: string) => void>()
  const refused = (name: string) => new DOMException('', name)
  const file = (status = 200, name: string | null = `inline; filename="${CODE}.pdf"`) =>
    new Response(status === 200 ? '%PDF-1.7' : null, { status, headers: name ? { 'Content-Disposition': name } : {} })
  const shared = () => share.mock.calls.map(([{ files }]) => files!.map((one) => [one.name, one.type, one.size]))
  const PDF_FILE = [CODE + '.pdf', 'application/pdf', 8]

  beforeEach(() => {
    const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)'
    vi.stubGlobal('navigator', { userAgent, standalone: true, onLine: true, share, canShare })
    canShare.mockReturnValue(true)
    share.mockResolvedValue()
    fetchPdf.mockImplementation(async () => file())
    URL.createObjectURL = () => 'blob:file'
    URL.revokeObjectURL = () => {}
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved(this.download)
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('goes to the sheet of the system under its name, and the app stays', async () => {
    show()
    await press('certificate-pdf')
    expect(fetchPdf.mock.calls.map(([url, { method }]) => [url, method])).toEqual([[PDF, 'GET']])
    expect(shared()).toEqual([[PDF_FILE]])
    expect([assign.mock.calls.length, saved.mock.calls.length]).toEqual([0, 0])
    expect([maybe('certificate-pdf-ready'), by('certificate-pdf').textContent]).toEqual([null, t.download])
  })

  it('the tap is too long ago: a word says that the file is there, and the next tap needs no server', async () => {
    share.mockRejectedValueOnce(refused('NotAllowedError'))
    show()
    const comesIntoSight = vi.fn()
    by('certificate-pdf').scrollIntoView = comesIntoSight
    await press('certificate-pdf')
    expect(textOf(by('certificate-pdf-ready'))).toBe(t.fileReady)
    expect(comesIntoSight.mock.calls).toEqual([[{ block: 'nearest' }]])
    expect(t.fileReady).toContain(t.download)
    await press('certificate-pdf')
    expect(shared()).toEqual([[PDF_FILE], [PDF_FILE]])
    expect([fetchPdf.mock.calls.length, maybe('certificate-pdf-ready'), saved.mock.calls.length]).toEqual([1, null, 0])
  })

  it('refused once more, or a phone that passes on no files: it is saved', async () => {
    share.mockRejectedValue(refused('NotAllowedError'))
    show()
    await press('certificate-pdf')
    await press('certificate-pdf')
    expect(saved.mock.calls).toEqual([[`${CODE}.pdf`]])
    canShare.mockReturnValue(false)
    await press('certificate-pdf')
    expect([saved.mock.calls.length, share.mock.calls.length]).toEqual([2, 2])
  })

  it.each(['AbortError', 'InvalidStateError'])('%s: the sheet was closed, or is open already', async (name) => {
    share.mockRejectedValue(refused(name))
    show()
    await press('certificate-pdf')
    expect([maybe('certificate-pdf-ready'), maybe('export-error'), saved.mock.calls.length]).toEqual([null, null, 0])
  })

  it.each([401, 410])(
    '%i: the page is read again, and leads to the login or says that it is revoked',
    async (status) => {
      fetchPdf.mockResolvedValue(file(status))
      show()
      await press('certificate-pdf')
      expect([refresh.mock.calls.length, assign.mock.calls.length, share.mock.calls.length]).toEqual([1, 0, 0])
    },
  )

  it('an answer that is no file of ours is an error', async () => {
    fetchPdf.mockResolvedValue(file(200, null))
    show()
    await press('certificate-pdf')
    expect(by('export-error').textContent).toContain(ru.export.failed)
    expect(share).not.toHaveBeenCalled()
  })
})

describe('the link', () => {
  it('is copied with the address of this site and a short word about it', async () => {
    writeText.mockResolvedValue()
    show()
    await press('certificate-copy-link')
    expect(writeText.mock.calls).toEqual([[`https://qadam.test/verify/${CODE}`]])
    expect(by('toast').textContent).toContain(ru.ui.copied)
    expect(maybe('certificate-link')).toBeNull()
  })

  it('a browser that does not let a page copy: the address stands there to be selected', async () => {
    writeText.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
    show()
    await press('certificate-copy-link')
    expect(by('certificate-link').textContent).toBe(`${t.copyByHand}https://qadam.test/verify/${CODE}`)
    expect(within(by('certificate-link')).getByText(`https://qadam.test/verify/${CODE}`).className).toContain(
      'select-all',
    )
    expect(maybe('toast')).toBeNull()
    writeText.mockResolvedValue()
    await press('certificate-copy-link')
    expect(maybe('certificate-link')).toBeNull()
  })
})

describe('the QR', () => {
  const svg = '<svg data-drawn="1"></svg>'
  const dialog = () => by('certificate-qr') as HTMLDialogElement

  it('comes from the server, stands large with the code under it, and is asked for once', async () => {
    let answer: (result: ActionResult<{ svg: string }>) => void = () => {}
    getVerifyQrSvg.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    show()
    await press('certificate-show-qr')
    expect(getVerifyQrSvg.mock.calls).toEqual([[{ code: CODE }]])
    expect(dialog().open).toBe(true)
    expect(within(dialog()).getByRole('heading', { name: t.qrTitle })).toBeTruthy()
    expect([maybe('certificate-qr-code'), within(dialog()).getByTestId('skeleton').dataset.variant]).toEqual([
      null,
      'card',
    ])
    await act(async () => answer({ ok: true, data: { svg } }))
    expect(by('certificate-qr-code').innerHTML).toContain('data-drawn')
    expect(by('certificate-qr-code').getAttribute('aria-label')).toBe(t.qrAlt)
    expect(within(dialog()).getByText(CODE)).toBeTruthy()
    fireEvent.click(within(dialog()).getByText(ru.ui.close))
    await act(async () => {})
    await press('certificate-show-qr')
    expect(getVerifyQrSvg).toHaveBeenCalledOnce()
  })

  it('a failure is said, and the button asks once more', async () => {
    getVerifyQrSvg.mockResolvedValueOnce({ ok: false, error: { key: 'errors.certificate_not_found' } })
    show()
    await press('certificate-show-qr')
    expect(maybe('certificate-qr-code')).toBeNull()
    expect(document.body.textContent).toContain(ru.errors.certificate_not_found)
    getVerifyQrSvg.mockResolvedValueOnce({ ok: true, data: { svg } })
    await act(async () => void fireEvent.click(within(dialog()).getByText(ru.ui.retry)))
    expect(by('certificate-qr-code').innerHTML).toContain('data-drawn')
  })

  it('without a connection nothing opens, and a word says why', async () => {
    network(false)
    show()
    await press('certificate-show-qr')
    expect(getVerifyQrSvg).not.toHaveBeenCalled()
    expect(dialog().open).toBe(false)
    expect(by('toast').textContent).toContain(ru.ui.offlineAction)
  })
})
