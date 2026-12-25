import { act, fireEvent, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScannerLabels, ScannerView } from '@/components/qr/scanner-view'
import { inIntl, renderWithIntl } from '../render'

const zxing = vi.hoisted(() => ({
  prepare: vi.fn(),
  purge: vi.fn(),
  detect: vi.fn(),
  created: vi.fn(),
}))
vi.mock('barcode-detector/ponyfill', () => ({
  ZXING_WASM_VERSION: '3.1.9',
  prepareZXingModule: zxing.prepare,
  purgeZXingModule: zxing.purge,
  BarcodeDetector: class {
    detect = zxing.detect
    constructor(options: unknown) {
      zxing.created(options)
    }
  },
}))

const LABELS = Object.fromEntries(
  (
    [
      'explainerTitle',
      'explainerBody',
      'allow',
      'hint',
      'view',
      'starting',
      'checking',
      'slow',
      'torch',
      'denied',
      'deniedIphone',
      'deniedAndroid',
      'retry',
      'busy',
      'noCamera',
      'unsupported',
      'failed',
      'offline',
      'offlineBody',
      'safariTip',
    ] satisfies (keyof ScannerLabels)[]
  ).map((key) => [key, `[${key}]`]),
) as ScannerLabels
const ARU = 'qadam:p:seedAruParticipant0001'
const ERASYL = 'qadam:p:seedErasylParticipant2'

class FakeTrack extends EventTarget {
  stop = vi.fn()
  applyConstraints = vi.fn(async () => {})
  constructor(private torch?: boolean) {
    super()
  }
  getCapabilities = () => ({ torch: this.torch })
}
const refusal = (name: string) => Object.assign(new Error(name), { name })

let tracks: FakeTrack[] = []
let torch: boolean | undefined
let inView: string[] = []
let visibility: DocumentVisibilityState = 'visible'
let online = true
const getUserMedia = vi.fn()
const vibrate = vi.fn()

const setNavigator = (key: string, value: unknown) =>
  Object.defineProperty(navigator, key, { configurable: true, get: () => value })
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const show = (state: DocumentVisibilityState) =>
  act(async () => {
    visibility = state
    document.dispatchEvent(new Event('visibilitychange'))
  })
const setOnline = (value: boolean) =>
  act(async () => {
    online = value
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  })
const running = () => tracks.filter((track) => track.stop.mock.calls.length === 0).length
const status = () => screen.getByRole('region', { name: 'Субботник' }).dataset.status
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  await pass(0)
}

type Props = Partial<Omit<ComponentProps<typeof ScannerView>, 'mode' | 'counters'>>
/** A fresh module per test: it remembers the decoder and that the camera was allowed. */
async function open(props: Props = {}) {
  const { ScannerView: View } = await import('@/components/qr/scanner-view')
  const onDecode = vi.fn()
  const view = (extra: Props = {}) => (
    <View
      mode="attendance"
      title="Субботник"
      labels={LABELS}
      onDecode={onDecode as never}
      {...(props as object)}
      {...(extra as object)}
    />
  )
  const result = renderWithIntl(view())
  await pass(0)
  return { ...result, onDecode, again: (extra: Props) => result.rerender(inIntl(view(extra))), view }
}
async function openRunning(props: Props = {}) {
  const opened = await open(props)
  await press('[allow]')
  await pass(0)
  return opened
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  tracks = []
  torch = undefined
  inView = []
  visibility = 'visible'
  online = true
  getUserMedia.mockReset().mockImplementation(async () => {
    const track = new FakeTrack(torch)
    tracks.push(track)
    return { getTracks: () => [track], getVideoTracks: () => [track] }
  })
  vibrate.mockReset()
  zxing.prepare.mockReset().mockResolvedValue({})
  zxing.purge.mockReset()
  zxing.created.mockReset()
  zxing.detect.mockReset().mockImplementation(async () => inView.map((rawValue) => ({ rawValue })))
  setNavigator('mediaDevices', { getUserMedia })
  setNavigator('vibrate', vibrate)
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online })
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const key of ['mediaDevices', 'vibrate', 'onLine', 'userAgent']) Reflect.deleteProperty(navigator, key)
})

describe('the camera (docs/02 §5.7.9)', () => {
  it('explains itself first and asks for the back camera only after the tap', async () => {
    await open()
    expect(screen.getByTestId('scan-explainer').textContent).toContain('[explainerBody]')
    expect(getUserMedia).not.toHaveBeenCalled()
    await press('[allow]')
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    })
    expect(status()).toBe('scanning')
    expect(screen.getByText('[hint]')).toBeTruthy()
    const video = screen.getByLabelText<HTMLVideoElement>('[view]')
    expect(video.muted && video.autoplay && video.hasAttribute('playsinline')).toBe(true)
    // the pressed button has gone: the keyboard stays with the scanner
    expect(document.activeElement).toBe(screen.getByRole('region'))
  })

  it('says that it is starting until the first frame', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(0)
    await openRunning()
    expect(status()).toBe('starting')
    expect(screen.getByText('[starting]')).toBeTruthy()
    expect(zxing.detect).not.toHaveBeenCalled()
  })

  it('stops every track on unmount, also when the permission comes too late', async () => {
    const first = await openRunning()
    first.unmount()
    expect(tracks).toHaveLength(1)
    expect(running()).toBe(0)

    let allow = () => {}
    const stream = await getUserMedia.getMockImplementation()!()
    getUserMedia.mockImplementation(() => new Promise((resolve) => (allow = () => resolve(stream))))
    const second = await open() // allowed in this visit: no second explanation
    expect(status()).toBe('starting')
    second.unmount()
    allow()
    await pass(0)
    expect(running()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('turns the camera off while paused and on again after', async () => {
    const { again } = await openRunning()
    again({ paused: true })
    await pass(0)
    expect([status(), running()]).toEqual(['paused', 0])
    again({ paused: false })
    await pass(0)
    expect([status(), running(), tracks.length]).toEqual(['scanning', 1, 2])
  })

  it('turns the camera off in a hidden tab and on again after', async () => {
    await openRunning()
    await show('hidden')
    await pass(1000)
    expect([status(), running()]).toEqual(['paused', 0])
    await show('visible')
    await pass(0)
    expect([status(), running()]).toEqual(['scanning', 1])
  })

  it('pauses without a network, before and after the start', async () => {
    await open()
    await setOnline(false)
    expect(screen.getByTestId('scan-offline').textContent).toBe('[offline][offlineBody]')
    expect(screen.queryByTestId('scan-explainer')).toBeNull()
    await setOnline(true)
    await press('[allow]')
    expect(running()).toBe(1)
    await setOnline(false)
    expect(running()).toBe(0)
    expect(screen.getByRole('status').textContent).toBe('[offline][offlineBody]')
    await setOnline(true)
    await pass(0)
    expect([screen.queryByTestId('scan-offline'), status(), running()]).toEqual([null, 'scanning', 1])
  })

  it.each([
    ['NotAllowedError', 'denied', '[denied]', true],
    ['SecurityError', 'denied', '[denied]', true],
    ['NotReadableError', 'busy', '[busy]', true],
    ['AbortError', 'busy', '[busy]', true],
    ['NotFoundError', 'noCamera', '[noCamera]', false],
    ['OverconstrainedError', 'noCamera', '[noCamera]', false],
    ['SomethingNew', 'failed', '[failed]', true],
  ])('explains %s', async (name, state, text, retry) => {
    getUserMedia.mockRejectedValueOnce(refusal(name))
    await openRunning()
    expect(status()).toBe(state)
    expect(screen.getByRole('alert').textContent).toContain(text)
    expect(Boolean(screen.queryByRole('button', { name: '[retry]' }))).toBe(retry)
  })

  it('starts again from the refusal', async () => {
    getUserMedia.mockRejectedValueOnce(refusal('NotAllowedError'))
    await openRunning()
    await press('[retry]')
    expect([status(), getUserMedia.mock.calls.length]).toEqual(['scanning', 2])
  })

  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) Safari/604.1', '[denied][deniedIphone][retry]'],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile Safari/537.36', '[denied][deniedAndroid][retry]'],
    ['Mozilla/5.0 (Macintosh)', '[denied][deniedIphone][deniedAndroid][retry]'],
  ])('shows the way back for %s', async (userAgent, text) => {
    setNavigator('userAgent', userAgent)
    getUserMedia.mockRejectedValueOnce(refusal('NotAllowedError'))
    await openRunning()
    expect(screen.getByRole('alert').textContent).toBe(text)
  })

  it('says so when the browser has no camera API', async () => {
    setNavigator('mediaDevices', undefined)
    await openRunning()
    expect([status(), screen.getByRole('alert').textContent]).toEqual(['insecure', '[unsupported]'])
  })

  it('reports a camera that was taken away', async () => {
    await openRunning()
    await act(async () => tracks[0]!.dispatchEvent(new Event('ended')))
    expect([status(), running()]).toEqual(['busy', 0])
  })

  it('offers the torch only when the camera has one', async () => {
    await openRunning()
    expect(screen.queryByRole('button', { name: '[torch]' })).toBeNull()
  })

  it('switches the torch', async () => {
    torch = true
    await openRunning()
    const button = screen.getByRole('button', { name: '[torch]' })
    expect(button.getAttribute('aria-pressed')).toBe('false')
    await press('[torch]')
    expect(tracks[0]!.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] })
    expect(button.getAttribute('aria-pressed')).toBe('true')
    tracks[0]!.applyConstraints.mockRejectedValueOnce(refusal('OverconstrainedError'))
    await press('[torch]')
    expect(button.getAttribute('aria-pressed')).toBe('true')
  })

  it('recommends Safari only to an app on the iPhone home screen', async () => {
    const first = await open()
    expect(screen.queryByText('[safariTip]')).toBeNull()
    first.unmount()
    setNavigator('userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)')
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('standalone') }))
    await open()
    expect(screen.getByText('[safariTip]')).toBeTruthy()
  })
})

describe('the start', () => {
  it('opens one camera for two starts', async () => {
    const { useQrScanner } = await import('@/components/qr/use-qr-scanner')
    let scanner: ReturnType<typeof useQrScanner>
    function Probe() {
      scanner = useQrScanner({ onDecode: () => {} })
      return <video ref={scanner.videoRef} />
    }
    renderWithIntl(<Probe />)
    await act(async () => {
      scanner.start()
      scanner.start()
    })
    await act(async () => scanner.start())
    await pass(0)
    expect([getUserMedia.mock.calls.length, running(), scanner!.status]).toEqual([1, 1, 'scanning'])
  })
})

describe('the decoder', () => {
  it('loads when a scanner mounts, with the WASM of our own origin', async () => {
    await import('@/components/qr/scanner-view')
    await pass(0)
    expect(zxing.prepare).not.toHaveBeenCalled()
    await open()
    expect(zxing.prepare).toHaveBeenCalledTimes(1)
    const [{ overrides, fireImmediately }] = zxing.prepare.mock.calls[0]!
    expect(fireImmediately).toBe(true)
    expect(overrides.locateFile('zxing_reader.wasm', 'https://cdn/')).toBe('/vendor/zxing/3.1.9/zxing_reader.wasm')
    expect(overrides.locateFile('other.js', 'https://cdn/')).toBe('https://cdn/other.js')
    expect(zxing.created).toHaveBeenCalledWith({ formats: ['qr_code'] })
    await press('[allow]')
    expect(zxing.prepare).toHaveBeenCalledTimes(1)
  })

  it('tells when it does not load, and loads it again on retry', async () => {
    zxing.prepare.mockRejectedValue(new Error('404'))
    await openRunning()
    expect([status(), running()]).toEqual(['failed', 0])
    expect(zxing.purge).toHaveBeenCalled()
    zxing.prepare.mockResolvedValue({})
    await press('[retry]')
    expect([status(), running()]).toEqual(['scanning', 1])
  })

  const native = (formats: string[], detect = vi.fn(async () => inView.map((rawValue) => ({ rawValue })))) => {
    vi.stubGlobal(
      'BarcodeDetector',
      class {
        static getSupportedFormats = async () => formats
        detect = detect
      },
    )
    return detect
  }

  it('prefers the browser’s own detector', async () => {
    const detect = native(['qr_code', 'ean_13'])
    inView = [ARU]
    const { onDecode } = await openRunning()
    expect(detect).toHaveBeenCalled()
    expect(zxing.prepare).not.toHaveBeenCalled()
    expect(onDecode).toHaveBeenCalledExactlyOnceWith(ARU)
  })

  it('does without it when it reads no QR codes', async () => {
    native(['ean_13'])
    await open()
    expect(zxing.prepare).toHaveBeenCalled()
  })

  it('goes on with zxing when the browser’s detector has no service behind it', async () => {
    const detect = native(['qr_code'])
    detect.mockRejectedValue(refusal('NotSupportedError'))
    inView = [ARU]
    const { onDecode } = await openRunning()
    await pass(200)
    expect(status()).toBe('scanning')
    expect(onDecode).toHaveBeenCalledExactlyOnceWith(ARU)
  })

  it('goes on with zxing when the browser’s detector never answers', async () => {
    native(['qr_code']).mockReturnValue(new Promise(() => {}))
    inView = [ARU]
    const { onDecode } = await openRunning()
    expect(zxing.prepare).not.toHaveBeenCalled()
    await pass(3200)
    expect(status()).toBe('scanning')
    expect(onDecode).toHaveBeenCalledExactlyOnceWith(ARU)
  })

  it('loads nothing more when the scanner closes before that', async () => {
    native(['qr_code']).mockReturnValue(new Promise(() => {}))
    const { unmount } = await openRunning()
    unmount()
    await pass(5000)
    expect(zxing.prepare).not.toHaveBeenCalled()
  })

  it('gives up when zxing cannot work either', async () => {
    zxing.detect.mockRejectedValue(refusal('NotSupportedError'))
    await openRunning()
    await pass(200)
    expect([status(), running()]).toEqual(['failed', 0])
  })

  it('survives one bad frame', async () => {
    zxing.detect.mockRejectedValueOnce(refusal('InvalidStateError'))
    const { onDecode } = await openRunning()
    inView = [ARU]
    await pass(120)
    expect(onDecode).toHaveBeenCalledExactlyOnceWith(ARU)
  })
})

describe('reading codes', () => {
  it('looks every 120 ms and passes the same text on once in 4 s', async () => {
    const { onDecode } = await openRunning()
    const looks = zxing.detect.mock.calls.length
    await pass(1200)
    expect(zxing.detect.mock.calls.length - looks).toBe(10)
    inView = [ARU]
    await pass(3900)
    expect(onDecode).toHaveBeenCalledTimes(1)
    await pass(400)
    expect(onDecode).toHaveBeenCalledTimes(2)
  })

  it('takes two codes in one picture one after the other, without going back and forth', async () => {
    const { onDecode } = await openRunning()
    inView = [ARU, ERASYL]
    await pass(3000)
    expect(onDecode.mock.calls.map(([text]) => text)).toEqual([ARU, ERASYL])
  })

  it('waits for the answer, says so after 300 ms, and vibrates for a mark', async () => {
    let answer: (marked: boolean) => void = () => {}
    const onDecode = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)))
    await openRunning({ onDecode })
    inView = [ARU, ERASYL]
    await pass(280)
    expect(screen.queryByTestId('scan-checking')).toBeNull()
    await pass(200)
    expect(screen.getByTestId('scan-checking').textContent).toBe('[checking]')
    await pass(4000)
    expect(screen.getByTestId('scan-checking').textContent).toBe('[slow]')
    expect(onDecode).toHaveBeenCalledTimes(1)
    answer(true)
    await pass(0)
    expect(screen.queryByTestId('scan-checking')).toBeNull()
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(30)
    // the same person is still in the picture: the next one is asked about, not the same again
    await pass(240)
    expect(onDecode.mock.calls).toEqual([[ARU], [ERASYL]])
    answer(false)
    await pass(0)
    expect(vibrate).toHaveBeenCalledTimes(1)
  })

  it('goes on after 8 s without an answer, and after a failed one', async () => {
    const onDecode = vi.fn<(text: string) => Promise<void>>()
    onDecode.mockImplementationOnce(() => new Promise(() => {}))
    onDecode.mockRejectedValueOnce(new Error('lost'))
    await openRunning({ onDecode })
    inView = [ARU]
    await pass(1000)
    inView = [ERASYL]
    await pass(6500)
    expect(onDecode).toHaveBeenCalledTimes(1)
    await pass(1000)
    expect(onDecode).toHaveBeenCalledTimes(2)
    inView = ['third']
    await pass(240)
    expect(onDecode).toHaveBeenCalledTimes(3)
  })
})

describe('window.__qadamScan', () => {
  it('does not exist outside the test build', async () => {
    vi.stubEnv('NEXT_PUBLIC_E2E', '')
    await open()
    expect(window.__qadamScan).toBeUndefined()
  })

  it('feeds the same handler without a camera', async () => {
    vi.stubEnv('NEXT_PUBLIC_E2E', '1')
    setNavigator('mediaDevices', undefined)
    const { onDecode, again, unmount } = await open()
    expect(screen.getByTestId('scan-explainer')).toBeTruthy()
    act(() => window.__qadamScan!(ARU))
    act(() => window.__qadamScan!(ARU))
    expect(onDecode).toHaveBeenCalledExactlyOnceWith(ARU)
    await pass(4000)
    act(() => window.__qadamScan!(ARU))
    expect(onDecode).toHaveBeenCalledTimes(2)
    again({ paused: true })
    act(() => window.__qadamScan!(ERASYL))
    expect(onDecode).toHaveBeenCalledTimes(2)
    unmount()
    expect(window.__qadamScan).toBeUndefined()
  })
})

it('leaves the coupon layout to P6', async () => {
  const { ScannerView: View } = await import('@/components/qr/scanner-view')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(() =>
    renderWithIntl(
      <View mode="coupon" title="Буфет" labels={LABELS} onDecode={() => {}} counters={{ issued: 1, mine: 0 }} />,
    ),
  ).toThrow('P6')
})
