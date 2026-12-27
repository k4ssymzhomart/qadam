import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { createDeduper, useQrScanner } from '@/components/qr/use-qr-scanner'
import { AUTO_RETURN_MS, DEDUPE_MS } from '@/features/launch/config'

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
const FRAME_MS = 1000 / 30

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('createDeduper (docs/04 §5.9 rule 5)', () => {
  it('ignores the same code for 4 seconds, lets another one pass, and the same one after that', () => {
    const codes = createDeduper(DEDUPE_MS)
    expect(codes.take(A)).toBe(true)
    vi.advanceTimersByTime(3_999)
    expect(codes.take(A)).toBe(false)
    expect(codes.take(B)).toBe(true)
    vi.advanceTimersByTime(1)
    expect(codes.take(A)).toBe(true)
    expect(codes.take(B)).toBe(false)
  })

  /** One picture 30 times a second for so many seconds: how often it was taken for new */
  const film = (codes: ReturnType<typeof createDeduper>, seconds: number, picture = [A]) => {
    let taken = 0
    for (let frame = 0; frame < seconds * 30; frame++) {
      for (const code of picture) if (codes.take(code)) taken++
      vi.advanceTimersByTime(FRAME_MS)
    }
    return taken
  }

  it('takes a code once, however often the camera reads the same picture', () => {
    expect(film(createDeduper(DEDUPE_MS), 3.9)).toBe(1)
    expect(film(createDeduper(DEDUPE_MS), 3.9, [A, B])).toBe(2)
  })

  it('counts from the moment a code was handled when that took long', () => {
    const codes = createDeduper(DEDUPE_MS)
    codes.take(A)
    vi.advanceTimersByTime(25_000) // three attempts
    codes.handled(A)
    vi.advanceTimersByTime(3_999)
    expect(codes.take(A)).toBe(false)
    vi.advanceTimersByTime(1)
    expect(codes.take(A)).toBe(true)
  })

  it('does not care when the phone corrects its clock', () => {
    const codes = createDeduper(DEDUPE_MS)
    codes.take(A)
    vi.setSystemTime(Date.now() - 2 * 3_600_000)
    vi.advanceTimersByTime(DEDUPE_MS)
    expect(codes.take(A)).toBe(true)
    vi.setSystemTime(Date.now() + 2 * 3_600_000)
    expect(codes.take(A)).toBe(false)
  })
})

describe('the scanner behind a result', () => {
  const stop = vi.fn()
  const getUserMedia = vi.fn()
  let inView: string[] = []
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  type Props = Parameters<typeof useQrScanner>[0]
  function Scanner(props: Props) {
    const { videoRef, start, status, waiting } = useQrScanner(props)
    return (
      <>
        <video ref={videoRef} />
        <button onClick={start}>{status}</button>
        <output>{waiting}</output>
      </>
    )
  }

  async function open({ onDecode = vi.fn(), ...props }: Partial<Omit<Props, 'onDecode'>> & { onDecode?: Mock } = {}) {
    const at = (reading: boolean) => <Scanner onDecode={onDecode} reading={reading} {...props} />
    const { rerender } = render(at(true))
    fireEvent.click(screen.getByRole('button'))
    await pass(200)
    expect(screen.getByRole('button').textContent).toBe('scanning')
    return { onDecode, read: (reading: boolean) => rerender(at(reading)) }
  }

  beforeEach(() => {
    inView = []
    stop.mockReset()
    zxing.detect.mockReset().mockImplementation(async () => inView.map((rawValue) => ({ rawValue })))
    getUserMedia.mockReset().mockImplementation(async () => {
      const track = Object.assign(new EventTarget(), { stop })
      return { getTracks: () => [track], getVideoTracks: () => [track] }
    })
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })

  it('reads nothing, keeps the camera, and goes on without a second start', async () => {
    const { onDecode, read } = await open()
    inView = [A]
    await pass(240)
    expect(onDecode).toHaveBeenCalledExactlyOnceWith(A)

    read(false)
    inView = [B]
    const looks = zxing.detect.mock.calls.length
    await pass(20_000)
    expect(zxing.detect.mock.calls.length).toBe(looks)
    expect(onDecode).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button').textContent).toBe('scanning')
    expect(stop).not.toHaveBeenCalled()

    read(true)
    await pass(240)
    expect(onDecode).toHaveBeenLastCalledWith(B)
    expect(getUserMedia).toHaveBeenCalledTimes(1)
  })

  it('drops the picture that it was looking at when the result came', async () => {
    const { onDecode, read } = await open()
    const codes = [{ rawValue: A }]
    zxing.detect.mockImplementationOnce(() => new Promise((seen) => setTimeout(() => seen(codes), 500)))
    await pass(200)
    read(false)
    await pass(1_000)
    expect(onDecode).not.toHaveBeenCalled()
  })

  it('does not show the same result again when it is closed over the same phone', async () => {
    const { onDecode, read } = await open()
    inView = [A]
    await pass(240)
    read(false)
    await pass(30_000) // «Уже использован» waits for a tap
    read(true)
    await pass(DEDUPE_MS - 500)
    expect(onDecode).toHaveBeenCalledTimes(1)
  })

  it('serves the next student while the last one still holds up the phone', async () => {
    const { onDecode, read } = await open()
    inView = [A]
    await pass(240)
    read(false)
    await pass(AUTO_RETURN_MS)
    read(true)
    inView = [A, B]
    await pass(240)
    expect(onDecode.mock.calls).toEqual([[A], [B]])
  })

  it('holdAtMostMs null: one coupon at a time, however many attempts its answer takes', async () => {
    let answer: () => void = () => {}
    const onDecode = vi.fn(() => new Promise<void>((resolve) => (answer = resolve)))
    await open({ onDecode, holdAtMostMs: null })
    inView = [A]
    await pass(240)
    inView = [B]
    await pass(24_000)
    expect(onDecode.mock.calls).toEqual([[A]])
    expect(screen.getByRole('status').textContent).toBe('slow') // not a word less while it still asks
    answer()
    await pass(240)
    expect(onDecode.mock.calls).toEqual([[A], [B]])
  })
})
