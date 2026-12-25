'use client'
import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type RefObject } from 'react'

declare global {
  interface Window {
    /** Playwright only (docs/03 §19.4): hands a decoded text to the mounted scanner, without a camera. */
    __qadamScan?: (text: string) => void
  }
}

export type ScannerError =
  /** the person or the system refused the camera */
  | 'denied'
  | 'noCamera'
  | 'busy'
  /** no camera API: http, or a browser inside another app */
  | 'insecure'
  /** the decoder did not load */
  | 'failed'
export type ScannerStatus = 'idle' | 'starting' | 'scanning' | 'paused' | ScannerError

/** May answer with a promise: the scanner reads no other code until it settles. It should not reject. */
export type OnDecode<T = unknown> = (text: string) => T | Promise<T>

type ScannerOptions = {
  onDecode: OnDecode
  /** Turns the camera off, e.g. while a sheet is open or the phone is offline */
  paused?: boolean
  /** How long the same text is ignored after it was handled */
  dedupeMs?: number
}

export type QrScanner = {
  videoRef: RefObject<HTMLVideoElement | null>
  status: ScannerStatus
  /** The answer to the last code takes longer than 300 ms, longer than 4 s */
  waiting: 'checking' | 'slow' | null
  /** The first start and every retry; call it from a tap. Harmless while the camera runs. */
  start: () => void
  /** `null` when the camera has no torch (or does not say so, as on most iPhones) */
  torch: boolean | null
  toggleTorch: () => void
}

const CAMERA: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
}
const DECODE_EVERY_MS = 120
const DEDUPE_MS = 4000
const CHECKING_AFTER_MS = 300
const SLOW_AFTER_MS = 4000
/** A request that never answers must not stop the queue at the door. */
const HOLD_AT_MOST_MS = 8000
/** The browser's own detector may take a picture and never answer: seen in Chromium on a Mac. */
const DETECT_AT_MOST_MS = 3000

type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type DetectorClass = {
  new (options: { formats: string[] }): Detector
  getSupportedFormats(): Promise<string[]>
}

const nameOf = (error: unknown) => (error as { name?: string } | null)?.name

async function nativeDetector(): Promise<Detector | null> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector
  if (!Native) return null
  try {
    const formats = await Native.getSupportedFormats()
    return formats.includes('qr_code') ? new Native({ formats: ['qr_code'] }) : null
  } catch {
    return null
  }
}

/** iOS Safari, Firefox and most desktops: zxing, with its WASM from our own origin instead of a CDN. */
async function zxingDetector(): Promise<Detector> {
  const zxing = await import('barcode-detector/ponyfill')
  const base = `/vendor/zxing/${zxing.ZXING_WASM_VERSION}/`
  try {
    await zxing.prepareZXingModule({
      overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? base : prefix) + path },
      fireImmediately: true,
    })
  } catch (error) {
    zxing.purgeZXingModule() // it would keep the failed download for good
    throw error
  }
  return new zxing.BarcodeDetector({ formats: ['qr_code'] })
}

/** Silence counts as «no service behind it». */
async function answered<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const silence = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DOMException('No answer', 'NotSupportedError')), DETECT_AT_MOST_MS)
  })
  try {
    return await Promise.race([work, silence])
  } finally {
    clearTimeout(timer)
  }
}

let detector: Promise<Detector> | null = null

function keep(loading: Promise<Detector>): Promise<Detector> {
  detector = loading
  loading.catch(() => {
    detector = null
  })
  return loading
}
const loadDetector = () => detector ?? keep(nativeDetector().then((native) => native ?? zxingDetector()))

/** The camera was allowed since this page loaded: a scanner that opens again needs no explanation. */
let allowed = false

function cameraError(error: unknown): ScannerError {
  switch (nameOf(error)) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'noCamera'
    case 'NotReadableError':
    case 'AbortError':
      return 'busy'
    default:
      return 'failed'
  }
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/**
 * The camera engine of every scanner (docs/03 §17.4): one stream while it is wanted, no track left running after a
 * pause, in a hidden tab or after unmount. Render `<video ref={videoRef} playsInline muted autoPlay>` for every status
 * except `idle` and the errors.
 */
export function useQrScanner({ onDecode, paused = false, dedupeMs = DEDUPE_MS }: ScannerOptions): QrScanner {
  const videoRef = useRef<HTMLVideoElement>(null)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const [started, setStarted] = useState(() => allowed)
  const [error, setError] = useState<ScannerError | null>(null)
  const [camera, setCamera] = useState<{ torch: boolean | null } | null>(null)
  const [waiting, setWaiting] = useState<QrScanner['waiting']>(null)
  const visible = useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState !== 'hidden',
    () => true,
  )
  const seen = useRef(new Map<string, number>())
  const held = useRef(0)

  async function hold(text: string, answer: Promise<unknown>) {
    held.current++
    const timers = [
      setTimeout(() => setWaiting('checking'), CHECKING_AFTER_MS),
      setTimeout(() => setWaiting('slow'), SLOW_AFTER_MS),
    ]
    await Promise.race([
      answer.catch(() => undefined),
      new Promise((resolve) => timers.push(setTimeout(resolve, HOLD_AT_MOST_MS))),
    ])
    timers.forEach(clearTimeout)
    setWaiting(null)
    seen.current.set(text, Date.now()) // the code is often still in the picture
    held.current--
  }

  /** `true` when the text went to `onDecode`. */
  const accept = useEffectEvent((text: string): boolean => {
    if (paused) return false
    const now = Date.now()
    for (const [old, at] of seen.current) if (now - at >= dedupeMs) seen.current.delete(old)
    if (seen.current.has(text)) return false
    seen.current.set(text, now)
    const answer = onDecode(text)
    if (answer instanceof Promise) void hold(text, answer)
    return true
  })

  useEffect(() => {
    loadDetector().catch(() => {}) // `open` tries again and reports it
  }, [])

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_E2E !== '1') return
    window.__qadamScan = (text) => void accept(text)
    return () => {
      delete window.__qadamScan
    }
  }, [])

  const active = started && !error && !paused && visible
  useEffect(() => {
    const video = videoRef.current
    if (!active || !video) return
    let stopped = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let live = false
    let usingZxing = false

    const release = () => stream?.getTracks().forEach((track) => track.stop())
    const fail = (reason: ScannerError) => {
      if (!stopped) setError(reason) // the cleanup below then releases the camera
    }

    async function open(target: HTMLVideoElement) {
      if (!navigator.mediaDevices?.getUserMedia) return fail('insecure')
      try {
        stream = await navigator.mediaDevices.getUserMedia(CAMERA)
      } catch (reason) {
        return fail(cameraError(reason))
      }
      if (stopped) return release() // closed while the browser was asking
      allowed = true
      const track = stream.getVideoTracks()[0] ?? null
      trackRef.current = track
      track?.addEventListener('ended', () => fail('busy')) // taken by a call or unplugged; `stop()` fires no event
      target.srcObject = stream
      target.play()?.catch(() => {}) // `autoPlay` covers a refusal

      let current: Detector
      try {
        current = await loadDetector()
      } catch {
        return fail('failed')
      }

      async function read() {
        if (stopped) return
        if (target.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          if (!live) {
            live = true
            // Chrome on Android names the torch only once frames arrive
            const can = track?.getCapabilities?.() as { torch?: boolean } | undefined
            setCamera({ torch: can?.torch === true ? false : null })
          }
          if (held.current === 0) {
            try {
              const codes = await answered(current.detect(target))
              if (stopped) return
              for (const { rawValue } of codes) if (accept(rawValue)) break
            } catch (reason) {
              if (stopped) return
              // The browser's own detector has no service behind it: go on with zxing. Anything else is one bad frame.
              if (nameOf(reason) === 'NotSupportedError') {
                if (usingZxing) return fail('failed')
                usingZxing = true
                try {
                  current = await keep(zxingDetector())
                } catch {
                  return fail('failed')
                }
              }
            }
          }
        }
        if (!stopped) timer = setTimeout(read, DECODE_EVERY_MS)
      }
      void read()
    }
    void open(video)

    return () => {
      stopped = true
      clearTimeout(timer)
      release()
      video.srcObject = null
      trackRef.current = null
      setCamera(null)
    }
  }, [active])

  const start = useCallback(() => {
    setStarted(true)
    setError(null)
  }, [])

  const torch = camera?.torch ?? null
  async function switchTorch() {
    if (torch === null || !trackRef.current) return
    try {
      // `torch` is not in TypeScript's DOM types. The state is ours: iOS 18 reports it wrongly.
      await trackRef.current.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
      setCamera((now) => now && { torch: !torch })
    } catch {
      // the phone refused: the button keeps its state
    }
  }

  return {
    videoRef,
    status: error ?? (!started ? 'idle' : !active ? 'paused' : camera ? 'scanning' : 'starting'),
    waiting,
    start,
    torch,
    toggleTorch: () => void switchTorch(),
  }
}
