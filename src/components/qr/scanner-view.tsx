'use client'
import { useRef, type ReactNode } from 'react'
import { useInstallState } from '@/components/pwa/install-store'
import { useOnline } from '@/components/pwa/use-online'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Glyph } from '@/components/ui/glyph'
import { IconButton } from '@/components/ui/icon-button'
import { Notice } from '@/components/ui/notice'
import { Spinner } from '@/components/ui/spinner'
import { useInApp } from '@/features/launch/use-in-app'
import { CouponScannerView } from './coupon-scanner-view'
import { useQrScanner, type OnDecode, type ScannerStatus } from './use-qr-scanner'
import { Brackets } from './viewfinder'

/** Every text of the scanner. Attendance fills them from `scan.*` and `attendance.*`, coupons from `launch.scan.*`. */
export type ScannerLabels = {
  /** The explainer before the first start */
  explainerTitle: string
  explainerBody: string
  allow: string
  /** Under the picture */
  hint: string
  /** Names the picture for a screen reader */
  view: string
  starting: string
  checking: string
  slow: string
  torch: string
  denied: string
  /** How to allow the camera again, per system */
  deniedIphone: string
  deniedAndroid: string
  retry: string
  busy: string
  noCamera: string
  /** http, or a browser inside another app */
  unsupported: string
  /** The decoder did not load */
  failed: string
  offline: string
  offlineBody: string
  /** On an iPhone, when the app runs from the home screen */
  safariTip: string
}

type Common = {
  /** Names the scanner for assistive technology */
  title: string
  labels: ScannerLabels
  /** The camera is off while true, e.g. under an open sheet */
  paused?: boolean
}
type AttendanceProps = Common & {
  mode: 'attendance'
  /** Resolve with `true` when a person was marked: the phone then vibrates. */
  onDecode: OnDecode<boolean | void>
  counters?: undefined
}
/** `useCouponLabels` has them ready */
export type CouponScannerLabels = ScannerLabels & {
  /** Opens the field for a typed code */
  manual: string
}
/** Full screen (docs/02 §5.7.9) */
export type CouponProps = Omit<Common, 'labels'> & {
  mode: 'coupon'
  labels: CouponScannerLabels
  /** Settles when the code is dealt with, however long that takes: until then nothing else is read. */
  onDecode: OnDecode
  /** `false` under an open sheet: nothing is read, but the camera stays on. `paused` turns it off, and it takes a second to come back. */
  reading?: boolean
  /** A `ScanResult`, over everything: while it is there nothing is read, afterwards the scanner has the focus again */
  result?: ReactNode
  /** The way out, top left */
  closeHref: string
  /** «Ввести код вручную»: the only way to go on without a camera */
  onManual: () => void
  /** Behind the title: a `ConnectionChip` */
  headerActions?: ReactNode
  /** «Выдано: 132 · ты: 41» */
  counters?: ReactNode
  /** Behind «Ввести код вручную» and the torch: `IconButton`s */
  footer?: ReactNode
  /** Below the buttons while there is no picture: what else this person may do here, a `TextLink` */
  elsewhere?: ReactNode
}
export type ScannerViewProps = AttendanceProps | CouponProps

/** The QR scanner (docs/02 §5.7.9): it reads codes and explains the camera; what a code means is the caller's part. */
export function ScannerView(props: ScannerViewProps) {
  return props.mode === 'coupon' ? <CouponScannerView {...props} /> : <AttendanceScanner {...props} />
}

const RUNNING: ScannerStatus[] = ['starting', 'scanning', 'paused']

function AttendanceScanner({ title, labels, onDecode, paused = false }: AttendanceProps) {
  const region = useRef<HTMLElement>(null)
  const online = useOnline()
  const install = useInstallState()
  const os = useInApp()?.os
  const { videoRef, status, waiting, start, torch, toggleTorch } = useQrScanner({
    paused: paused || !online,
    onDecode: async (text) => {
      if (await onDecode(text)) navigator.vibrate?.(30)
    },
  })

  function begin() {
    region.current?.focus({ preventScroll: true }) // the pressed button is about to go
    start()
  }

  const progress = waiting ? labels[waiting] : status === 'starting' ? labels.starting : null
  let body: ReactNode
  if (!online || RUNNING.includes(status)) {
    body = (
      <>
        <div
          data-surface="ink"
          className="relative isolate aspect-square w-full overflow-hidden rounded-card bg-ink text-white"
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            aria-label={labels.view}
            className="absolute inset-0 size-full object-cover"
          />
          {online && (
            <div aria-hidden="true" className="absolute inset-0 m-auto size-7/10">
              <Brackets />
            </div>
          )}
          {/* always there, so that a screen reader hears what appears in it */}
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            {!online ? (
              <div data-testid="scan-offline" className="flex flex-col items-center gap-3">
                <Glyph name="wifi-off" width={40} height={40} />
                <p className="text-heading">{labels.offline}</p>
                <p className="text-label">{labels.offlineBody}</p>
              </div>
            ) : (
              progress && (
                <div
                  data-testid={waiting ? 'scan-checking' : undefined}
                  className="flex items-center gap-2 rounded-full bg-ink py-2 pr-4 pl-3 text-label"
                >
                  <Spinner size={20} tone="onColor" decorative />
                  {progress}
                </div>
              )
            )}
          </div>
          {online && torch !== null && (
            <IconButton
              glyph="torch"
              label={labels.torch}
              variant={torch ? 'white' : 'ink'}
              pressed={torch}
              onClick={toggleTorch}
              className="absolute right-2 bottom-2"
            />
          )}
        </div>
        {online && <p className="text-center text-label text-muted">{labels.hint}</p>}
      </>
    )
  } else if (status === 'idle') {
    body = (
      <EmptyState
        data-testid="scan-explainer"
        art="pegboard"
        title={labels.explainerTitle}
        body={labels.explainerBody}
        action={{ children: labels.allow, onClick: begin }}
      />
    )
  } else {
    const retry = (
      <Button variant="white" size="md" onClick={begin}>
        {labels.retry}
      </Button>
    )
    const problem = {
      denied: { text: labels.denied, action: retry },
      busy: { text: labels.busy, action: retry },
      failed: { text: labels.failed, action: retry },
      noCamera: { text: labels.noCamera, action: undefined },
      insecure: { text: labels.unsupported, action: undefined },
    }[status as Exclude<ScannerStatus, 'idle' | 'starting' | 'scanning' | 'paused'>]
    body = (
      <Notice tone="warning" live="alert" title={problem.text} action={problem.action}>
        {status === 'denied' && (
          <div className="flex flex-col gap-1">
            {os !== 'android' && <p>{labels.deniedIphone}</p>}
            {os !== 'ios' && <p>{labels.deniedAndroid}</p>}
          </div>
        )}
      </Notice>
    )
  }

  return (
    <section
      ref={region}
      tabIndex={-1}
      aria-label={title}
      data-status={status}
      className="mx-auto flex w-full max-w-column flex-col gap-3 focus:outline-hidden"
    >
      {body}
      {install?.ios && install.standalone && <Notice tone="info">{labels.safariTip}</Notice>}
    </section>
  )
}
