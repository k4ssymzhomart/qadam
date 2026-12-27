import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import type { ComponentProps, ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScannerView } from '@/components/qr/scanner-view'
import { useCouponLabels } from '@/components/qr/use-coupon-labels'
import { DEDUPE_MS } from '@/features/launch/config'
import { inIntl } from '../render'

const zxing = vi.hoisted(() => ({ detect: vi.fn() }))
vi.mock('barcode-detector/ponyfill', () => ({
  ZXING_WASM_VERSION: '3.1.9',
  prepareZXingModule: async () => ({}),
  purgeZXingModule: () => {},
  BarcodeDetector: class {
    detect = zxing.detect
  },
}))

const A = 'https://qadam.example/coupon/AbCdEfGhIjKlMnOpQrSt_-'
const B = 'https://qadam.example/coupon/BbCdEfGhIjKlMnOpQrSt_-'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36'

class FakeTrack extends EventTarget {
  stop = vi.fn()
  applyConstraints = vi.fn(async () => {})
  getCapabilities = () => ({ torch })
}
let tracks: FakeTrack[] = []
let torch: boolean | undefined
let inView: string[] = []
let online = true
const getUserMedia = vi.fn()
const lock = { released: false, release: vi.fn(async () => {}) }
const askForLock = vi.fn(async () => lock)

const setNavigator = (key: string, value: unknown) =>
  Object.defineProperty(navigator, key, { configurable: true, get: () => value })
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const setOnline = (value: boolean) =>
  act(async () => {
    online = value
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  })
const running = () => tracks.filter((track) => track.stop.mock.calls.length === 0).length
const region = () => screen.getByRole('region', { name: 'Буфет · BINOM' })
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await pass(0)
}

type Props = Partial<Extract<ComponentProps<typeof ScannerView>, { mode: 'coupon' }>>
/** A fresh module per test: it remembers the decoder and that the camera was allowed. */
async function open(props: Props = {}) {
  const { ScannerView: View } = await import('@/components/qr/scanner-view')
  const spies = { onDecode: vi.fn(async () => {}), onManual: vi.fn() }
  const { result: labels } = renderHook(useCouponLabels, {
    wrapper: ({ children }: { children: ReactNode }) => inIntl(<>{children}</>),
  })
  const view = (extra: Props = {}) =>
    inIntl(
      <View
        mode="coupon"
        title="Буфет · BINOM"
        labels={labels.current}
        closeHref="/home"
        headerActions={<span>180 мс</span>}
        counters="Выдано: 132 · ты: 41"
        footer={<button type="button">Моя смена</button>}
        {...spies}
        {...props}
        {...extra}
      />,
    )
  const { rerender, unmount } = render(view())
  await pass(0)
  return { ...spies, ...props, unmount, again: (extra: Props) => act(async () => rerender(view(extra))) }
}
async function openRunning(props: Props = {}) {
  const opened = await open(props)
  await press('Разрешить')
  await pass(0)
  return opened
}
const decoded = (spy: unknown) => (spy as ReturnType<typeof vi.fn>).mock.calls.map(([text]) => text)

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  tracks = []
  torch = undefined
  inView = []
  online = true
  lock.release.mockClear()
  askForLock.mockClear()
  getUserMedia.mockReset().mockImplementation(async () => {
    const track = new FakeTrack()
    tracks.push(track)
    return { getTracks: () => [track], getVideoTracks: () => [track] }
  })
  zxing.detect.mockReset().mockImplementation(async () => inView.map((rawValue) => ({ rawValue })))
  setNavigator('mediaDevices', { getUserMedia })
  setNavigator('wakeLock', { request: askForLock })
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  for (const key of ['mediaDevices', 'wakeLock', 'onLine', 'userAgent']) Reflect.deleteProperty(navigator, key)
})

describe('ScannerView mode="coupon" (docs/02 §5.7.9, docs/04 §4.7)', () => {
  it('explains the camera before it asks for it, and offers the way without it', async () => {
    const { onManual } = await open({ elsewhere: <a href="/scan?initiative=1">Отметить участников</a> })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Буфет · BINOM')
    expect(screen.getByRole('link', { name: 'Отметить участников' })).toBeTruthy()
    expect(screen.getByTestId('scan-explainer').textContent).toContain('Видео не сохраняется и никуда не отправляется.')
    expect(getUserMedia).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('scan-manual-open'))
    expect(onManual).toHaveBeenCalledTimes(1)
    await press('Разрешить')
    expect(region().dataset.status).toBe('scanning')
    expect(document.activeElement).toBe(region())
  })

  it('has room for another way to work, until the camera is on', async () => {
    await openRunning({ elsewhere: <a href="/scan?initiative=1">Отметить участников</a> })
    expect(screen.queryByRole('link', { name: 'Отметить участников' })).toBeNull()
    await setOnline(false)
    expect(screen.queryByRole('link', { name: 'Отметить участников' })).toBeNull()
  })

  it('shows hint, numbers and buttons under the picture, and closes to where it is told', async () => {
    const { onManual } = await openRunning()
    expect(screen.getByText('Наведи камеру на QR купона')).toBeTruthy()
    expect(screen.getByTestId('scan-counters').textContent).toBe('Выдано: 132 · ты: 41')
    expect(screen.getByRole('button', { name: 'Моя смена' })).toBeTruthy()
    expect(screen.getByText('180 мс')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Закрыть' }).getAttribute('href')).toBe('/home')
    expect(screen.queryByRole('button', { name: 'Фонарик' })).toBeNull() // the camera has none
    fireEvent.click(screen.getByTestId('scan-manual-open'))
    expect(onManual).toHaveBeenCalledTimes(1)
  })

  it('has a torch where the camera has one', async () => {
    torch = true
    await openRunning()
    const button = screen.getByRole('button', { name: 'Фонарик' })
    expect(button.getAttribute('aria-pressed')).toBe('false')
    await press('Фонарик')
    expect(tracks[0]!.applyConstraints).toHaveBeenCalledExactlyOnceWith({ advanced: [{ torch: true }] })
    expect(button.getAttribute('aria-pressed')).toBe('true')
  })

  it('keeps the screen of the phone on, from the first moment to the last', async () => {
    const { unmount } = await open()
    expect(askForLock).toHaveBeenCalledTimes(1)
    unmount()
    expect(lock.release).toHaveBeenCalledTimes(1)
  })
})

describe('one scan after another', () => {
  it('leaves the camera on behind a result, reads nothing there, and goes on right after', async () => {
    const { onDecode, again } = await openRunning()
    inView = [A]
    await pass(200)
    expect(decoded(onDecode)).toEqual([A])

    await again({ result: <div role="alert">Купон действителен</div> })
    expect(screen.getByRole('alert')).toBeTruthy()
    // what lies under the result is out of reach
    expect(screen.getByText('Моя смена').closest('[inert]')).toBeTruthy()
    expect(screen.getByRole('alert').closest('[inert]')).toBeNull()
    inView = [B]
    await pass(5_000)
    expect(decoded(onDecode)).toEqual([A])
    expect([running(), getUserMedia.mock.calls.length]).toEqual([1, 1])

    await again({ result: undefined })
    expect(document.activeElement).toBe(region())
    await pass(200)
    expect(decoded(onDecode)).toEqual([A, B])
    expect(getUserMedia).toHaveBeenCalledTimes(1)
  })

  it('the second tap of a double tap on the result presses nothing underneath', async () => {
    const { again } = await openRunning()
    const covered = () => Boolean(screen.getByText('Моя смена').closest('[inert]'))
    expect(covered()).toBe(false)
    await again({ result: <div role="alert" /> })
    await pass(2_500)
    await again({ result: undefined })
    await pass(300)
    expect(covered()).toBe(true)
    await pass(100)
    expect(covered()).toBe(false)
  })

  it('does not take the coupon that is still in the picture for a new one', async () => {
    const { onDecode, again } = await openRunning()
    inView = [A]
    await pass(200)
    await again({ result: <div role="alert" /> })
    await pass(2_500)
    await again({ result: undefined })
    await pass(DEDUPE_MS - 200)
    expect(decoded(onDecode)).toEqual([A])
    await pass(400)
    expect(decoded(onDecode)).toEqual([A, A])
  })

  it('waits for the answer to one code before it reads the next, however long that takes', async () => {
    let answer = () => {}
    const onDecode = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)))
    await openRunning({ onDecode })
    inView = [A]
    await pass(200)
    inView = [B]
    await pass(20_000)
    expect(decoded(onDecode)).toEqual([A])
    expect(screen.getByTestId('scan-checking').textContent).toBe('Сервер отвечает медленно…')
    await act(async () => answer())
    await pass(200)
    expect(decoded(onDecode)).toEqual([A, B])
  })

  it('says that it is checking only when that takes longer than a moment', async () => {
    const onDecode = vi.fn(() => new Promise<void>(() => {}))
    await openRunning({ onDecode })
    inView = [A]
    await pass(200)
    expect(screen.queryByTestId('scan-checking')).toBeNull()
    await pass(300)
    expect(screen.getByTestId('scan-checking').textContent).toBe('Проверяем…')
    expect(screen.getByRole('status').contains(screen.getByTestId('scan-checking'))).toBe(true)
  })

  it('under a sheet the camera stays on and reads nothing', async () => {
    const { onDecode, again } = await openRunning()
    await again({ reading: false })
    inView = [A]
    await pass(3_000)
    expect(onDecode).not.toHaveBeenCalled()
    expect(running()).toBe(1)
    await again({ reading: true })
    await pass(200)
    expect(decoded(onDecode)).toEqual([A])
    expect(getUserMedia).toHaveBeenCalledTimes(1)
  })
})

describe('without network (L5)', () => {
  it('stops, says that nothing may be handed out, and goes on by itself', async () => {
    const { onDecode } = await openRunning()
    await setOnline(false)
    expect(screen.getByTestId('scan-offline').textContent).toBe(
      'Нет сети — сканер на паузеБез зелёного экрана позицию не выдавай. Включи мобильный интернет — сканер продолжит сам.',
    )
    expect(running()).toBe(0)
    expect(screen.queryByTestId('scan-manual-open')).toBeNull()
    expect(screen.queryByText('180 мс')).toBeNull()
    inView = [A]
    await pass(5_000)
    expect(onDecode).not.toHaveBeenCalled()
    await setOnline(true)
    await pass(300)
    expect(screen.queryByTestId('scan-offline')).toBeNull()
    expect(running()).toBe(1)
    expect(decoded(onDecode)).toEqual([A])
  })
})

describe('without a picture', () => {
  const refuse = (name: string) => getUserMedia.mockRejectedValue(Object.assign(new Error(name), { name }))
  const alert = () => screen.getByRole('alert').textContent!

  it('a refusal explains the way back for this phone, and a second try is one tap', async () => {
    setNavigator('userAgent', ANDROID)
    refuse('NotAllowedError')
    await openRunning()
    expect(region().dataset.status).toBe('denied')
    expect(alert()).toContain('Нет доступа к камере')
    expect(alert()).toContain('Android: значок слева от адреса')
    expect(alert()).not.toContain('iPhone')
    expect(screen.getByTestId('scan-manual-open').dataset.variant).toBe('ghost')
    const before = getUserMedia.mock.calls.length
    await press('Попробовать снова')
    expect(getUserMedia.mock.calls.length).toBeGreaterThan(before)
  })

  it('a phone that says nothing about itself gets both ways', async () => {
    refuse('NotAllowedError')
    await openRunning()
    expect(alert()).toContain('iPhone: ')
    expect(alert()).toContain('Android: ')
  })

  it('tells an iPhone how to be asked only once', async () => {
    setNavigator('userAgent', IPHONE)
    await open()
    expect(screen.getByText(/^На iPhone сканируй в Safari\./)).toBeTruthy()
  })

  it.each([
    ['NotFoundError', 'noCamera', 'Камера не найдена.', false],
    ['NotReadableError', 'busy', 'Камера занята другим приложением.', true],
  ])('%s: the fact as the title, and what helps', async (name, status, title, again) => {
    refuse(name)
    const { onManual } = await openRunning()
    expect(region().dataset.status).toBe(status)
    expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Попробовать снова' }) !== null).toBe(again)
    // typing the code is the main way where no camera can help
    const manual = screen.getByTestId('scan-manual-open')
    expect(manual.dataset.variant).toBe(again ? 'ghost' : 'ink')
    fireEvent.click(manual)
    expect(onManual).toHaveBeenCalledTimes(1)
  })
})
