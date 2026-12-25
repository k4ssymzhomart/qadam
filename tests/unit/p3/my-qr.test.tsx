import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QRCard } from '@/components/qr/qr-card'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import { QrOfflineCache } from '@/features/volunteer/components/qr-offline-cache'
import { RotateQr } from '@/features/volunteer/components/rotate-qr'
import { renderQrSvg } from '@/lib/qr'
import { inIntl, renderWithIntl } from '../render'

const rotate = vi.hoisted(() => vi.fn())
vi.mock('@/features/volunteer/actions', () => ({ rotateParticipantToken: rotate }))
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), unstable_rethrow: () => {} }))

const KEY = 'qadam:qr:v1'
const ARU = 'qadam:p:seedAruParticipant0001'
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37"></svg>'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('QRCard (docs/02 §5.7.7)', () => {
  it('shows the code with its name and the holder', () => {
    renderWithIntl(<QRCard size={240} svg={SVG} holder="Аружан С. · 9 класс" data-testid="participant-qr" />)
    const qr = screen.getByRole('img', { name: 'QR-код участника' })
    expect(qr).toBe(screen.getByTestId('participant-qr'))
    expect(qr.querySelector('svg')).toBeTruthy()
    expect(screen.getByTestId('participant-qr-holder').textContent).toBe('Аружан С. · 9 класс')
  })

  it('renders nothing that is not an SVG of ours', () => {
    const { container } = renderWithIntl(<QRCard svg={'<img src=x onerror="alert(1)">'} />)
    expect(container.querySelector('img, [role=img]')).toBeNull()
  })

  it('never shows a used code again', () => {
    renderWithIntl(<QRCard state="used" svg={SVG} code="7K2F-9QX3" usedAt="Погашен в 12:41" alt="QR-код купона" />)
    expect(screen.queryByRole('img', { name: 'QR-код купона' })).toBeNull()
    expect(screen.getByText('Погашен в 12:41')).toBeTruthy()
  })

  it('says that a code comes from the phone', () => {
    renderWithIntl(<QRCard state="offlineCached" svg={SVG} code="7K2F-9QX3" />)
    expect(screen.getByRole('img')).toBeTruthy()
    expect(screen.getByText('Сохранено на телефоне')).toBeTruthy()
  })
})

describe('QrOfflineCache (docs/03 §11.4)', () => {
  it('keeps the four fields the offline page reads, and follows a new code', () => {
    const { rerender } = renderWithIntl(<QrOfflineCache payload={ARU} displayName="Аружан С." svg={SVG} />)
    const saved = JSON.parse(localStorage.getItem(KEY)!)
    expect(saved).toEqual({ payload: ARU, display_name: 'Аружан С.', qr_svg: SVG, saved_at: expect.any(String) })
    expect(Number.isNaN(Date.parse(saved.saved_at))).toBe(false)
    rerender(inIntl(<QrOfflineCache payload="qadam:p:new" displayName="Аружан С." svg={SVG} />))
    expect(JSON.parse(localStorage.getItem(KEY)!).payload).toBe('qadam:p:new')
  })

  it('does not break the page when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(() => renderWithIntl(<QrOfflineCache payload={ARU} displayName="Аружан С." svg={SVG} />)).not.toThrow()
  })
})

describe('«Обновить код»', () => {
  const open = async () => {
    renderWithIntl(
      <ToastProvider>
        <RotateQr />
        <Toaster />
      </ToastProvider>,
    )
    fireEvent.click(screen.getByTestId('participant-qr-rotate'))
    expect(screen.getByRole('dialog').textContent).toContain('Старый код перестанет работать.')
    expect(rotate).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(screen.getByTestId('confirm-sheet-confirm')))
    expect(rotate).toHaveBeenCalledTimes(1)
  }
  beforeEach(() => rotate.mockReset())

  it('asks first, then renews and closes', async () => {
    rotate.mockResolvedValue({ ok: true, data: undefined })
    await open()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.body.textContent).toContain('Код обновлён.')
  })

  it('stays open with the reason when it was renewed too often', async () => {
    rotate.mockResolvedValue({ ok: false, error: { key: 'rate_limited' } })
    await open()
    expect(screen.getByRole('dialog').querySelector('[data-tone="error"], [role="alert"]')).toBeTruthy()
  })
})

// Playwright Q1 sees the page behind the service worker; this runs the script of the static file.
describe('public/offline.html', () => {
  const html = readFileSync('public/offline.html', 'utf8')
  const visit = (path: string, locale: string) => {
    cleanup()
    document.cookie = `NEXT_LOCALE=${locale}; path=/`
    window.history.replaceState(null, '', path)
    document.documentElement.className = ''
    document.body.innerHTML = html.slice(html.indexOf('<main>'), html.indexOf('</main>') + 7)
    new Function(html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>')))()
  }
  const card = () => screen.queryByTestId('offline-card')
  const save = async () => {
    const qr_svg = await renderQrSvg(ARU)
    localStorage.setItem(KEY, JSON.stringify({ payload: ARU, display_name: '<b>Аружан</b> С.', qr_svg, saved_at: '' }))
  }
  afterEach(() => {
    document.cookie = 'NEXT_LOCALE=; path=/; max-age=0'
    window.history.replaceState(null, '', '/')
    document.body.innerHTML = ''
  })

  it.each([
    ['ru', 'Мой QR участника', 'Показан сохранённый код'],
    ['kk', 'Қатысушының QR-коды', 'Сақталған код көрсетілді'],
    ['en', 'My participant QR', 'Showing the saved code'],
  ])('opens the saved QR at once on /me/qr (%s)', async (locale, title, note) => {
    await save()
    visit('/me/qr', locale)
    expect(card()!.hidden).toBe(false)
    expect(card()!.textContent).toBe(`${title}<b>Аружан</b> С.${note}`)
    expect(card()!.querySelector('img')!.src).toMatch(/^data:image\/svg\+xml/)
    expect(screen.getByTestId('offline-show-qr').getAttribute('aria-expanded')).toBe('true')
  })

  it('waits for the button anywhere else', async () => {
    await save()
    visit('/explore', 'ru')
    expect(card()!.hidden).toBe(true)
    fireEvent.click(screen.getByTestId('offline-show-qr'))
    expect(card()!.hidden).toBe(false)
    expect(card()!.textContent).toBe('<b>Аружан</b> С.')
  })

  it('has no card on a phone that never opened the QR', () => {
    visit('/me/qr', 'ru')
    expect(card()).toBeNull()
    expect(document.documentElement.classList.contains('show-qr')).toBe(false)
  })
})
