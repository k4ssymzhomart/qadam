'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useInstallState } from '@/components/pwa/install-store'
import { useOnline } from '@/components/pwa/use-online'
import { Button, type ButtonProps } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Glyph } from '@/components/ui/glyph'
import { IconButton } from '@/components/ui/icon-button'
import { Notice } from '@/components/ui/notice'
import { Spinner } from '@/components/ui/spinner'
import type { InAppStatus } from '@/features/launch/inapp'
import { useInApp } from '@/features/launch/use-in-app'
import { cn } from '@/lib/cn'
import { useWakeLock } from '@/lib/use-wake-lock'
import type { CouponProps, CouponScannerLabels } from './scanner-view'
import { useQrScanner, type QrScanner, type ScannerStatus } from './use-qr-scanner'
import { Brackets } from './viewfinder'

/** How far apart the two taps of a double tap are at most */
const DOUBLE_TAP_MS = 350

/**
 * The scanner at the buffet, over the whole phone (docs/02 §5.7.9, §7.26). One camera for the whole shift: it stays on behind
 * a result and under a sheet, and the phone stays awake.
 */
export function CouponScannerView({ onDecode, paused = false, reading = true, ...rest }: CouponProps) {
  const answered = Boolean(rest.result)
  const region = useRef<HTMLElement>(null)
  const online = useOnline()
  const install = useInstallState()
  const os = useInApp()?.os
  const [handling, setHandling] = useState(false)
  const scanner = useQrScanner({
    paused: paused || !online,
    reading: reading && !answered,
    holdAtMostMs: null,
    onDecode: async (text) => {
      setHandling(true)
      try {
        await onDecode(text)
      } finally {
        setHandling(false)
      }
    },
  })
  useWakeLock(true)

  const wasAnswered = useRef(false)
  useEffect(() => {
    if (wasAnswered.current && !answered) region.current?.focus({ preventScroll: true })
    wasAnswered.current = answered
  }, [answered])

  // The second tap on «Понятно» comes when the button is gone, and would press what lies underneath
  const [covered, setCovered] = useState(answered)
  useEffect(() => {
    if (covered === answered) return
    const timer = setTimeout(() => setCovered(answered), answered ? 0 : DOUBLE_TAP_MS)
    return () => clearTimeout(timer)
  }, [covered, answered])

  return (
    <CouponScannerLayout
      {...rest}
      {...{ region, scanner, online, os, covered }}
      busy={handling || answered}
      fromHomeScreen={Boolean(install?.ios && install.standalone)}
    />
  )
}

type LayoutProps = Omit<CouponProps, 'mode' | 'onDecode' | 'paused' | 'reading'> & {
  region?: RefObject<HTMLElement | null>
  scanner: QrScanner
  online: boolean
  /** A code is being dealt with, or its result is on the screen */
  busy: boolean
  /** Nothing can be pressed: always so under a `result`, and for a moment afterwards */
  covered?: boolean
  os?: InAppStatus['os']
  /** An iPhone opened it from the home screen: there the browser may ask for the camera every time */
  fromHomeScreen?: boolean
}

const RUNNING: ScannerStatus[] = ['starting', 'scanning', 'paused']

/** The scanner as it looks at one moment; `CouponScannerView` finds out which. By itself only for /dev/ui. */
export function CouponScannerLayout({
  title,
  labels,
  result,
  closeHref,
  headerActions,
  counters,
  footer,
  elsewhere,
  onManual,
  region,
  scanner: { videoRef, status, waiting, start, torch, toggleTorch },
  online,
  busy,
  covered = false,
  os,
  fromHomeScreen = false,
}: LayoutProps) {
  const t = useTranslations('ui')
  const camera = !online || RUNNING.includes(status)
  const manual = { onClick: onManual, children: labels.manual, 'data-testid': 'scan-manual-open' }

  function begin() {
    region?.current?.focus({ preventScroll: true }) // the pressed button is about to go
    start()
  }

  const progress = waiting ? labels[waiting] : status === 'starting' ? labels.starting : null
  let body: ReactNode
  if (camera) {
    body = (
      <>
        {/* the picture takes the room that is left; the words without network take what they need */}
        <div
          className={cn(
            'relative isolate min-h-48 overflow-hidden',
            online ? 'flex-1 [container-type:size]' : 'shrink-0 grow',
          )}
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
            // the outline darkens everything around the square, up to the edges of the picture
            <div
              aria-hidden="true"
              className={cn(
                'absolute inset-x-0 top-0 bottom-8 m-auto size-[min(70cqw,80cqh,20rem)] outline-[100vmax] outline-ink/50',
                busy ? 'text-violet' : 'text-white',
              )}
            >
              <Brackets />
            </div>
          )}
          {/* always there, so that a screen reader hears what appears in it */}
          <div
            role="status"
            className={cn(
              'flex flex-col items-center justify-center p-6 text-center',
              online ? 'absolute inset-x-0 top-0 bottom-8' : 'relative min-h-full',
            )}
          >
            {!online ? (
              <div data-testid="scan-offline" className="flex max-w-reading flex-col items-center gap-3">
                <Glyph name="wifi-off" width={64} height={64} className="shrink-0" />
                <p className="max-w-full text-title wrap-break-word">{labels.offline}</p>
                <p className="max-w-full text-lead wrap-break-word">{labels.offlineBody}</p>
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
        </div>
        {online && (
          <div className="relative -mt-8 shrink-0 rounded-t-sheet bg-white px-5 pt-5 pb-[calc(1.25rem+var(--safe-bottom))] text-ink [--focus:var(--color-violet)]">
            <div className="mx-auto flex max-w-column flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <p className="text-label">{labels.hint}</p>
                {counters && (
                  <p data-testid="scan-counters" className="text-small text-muted tabular-nums">
                    {counters}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button {...manual} variant="soft" size="md" className="flex-[1_1_10rem]" />
                {/* on a narrow phone all of them go into the next row, not the last one alone */}
                <div className="flex gap-2 empty:hidden">
                  {torch !== null && (
                    <IconButton
                      glyph="torch"
                      label={labels.torch}
                      variant={torch ? 'lilac' : 'soft'}
                      pressed={torch}
                      onClick={toggleTorch}
                    />
                  )}
                  {footer}
                </div>
              </div>
            </div>
          </div>
        )}
      </>
    )
  } else {
    const { again, ...words } = explain(status, labels, os)
    const action: ButtonProps = again ? { children: again, onClick: begin } : manual
    body = (
      <div className="mx-auto flex w-full max-w-column flex-1 flex-col px-page pb-[calc(1.5rem+var(--safe-bottom))] max-[389px]:px-page-sm">
        {os === 'ios' && fromHomeScreen && <Notice tone="info">{labels.safariTip}</Notice>}
        <EmptyState
          {...words}
          art="pegboard"
          action={action}
          role={status === 'idle' ? undefined : 'alert'}
          data-testid={status === 'idle' ? 'scan-explainer' : undefined}
          className="flex-1"
        />
        {again && <Button {...manual} variant="ghost" block className="-mt-4" />}
        {elsewhere && <div className="flex justify-center">{elsewhere}</div>}
        {os === 'ios' && !fromHomeScreen && (
          <p className="mt-2 text-center text-small text-muted">{labels.safariTip}</p>
        )}
      </div>
    )
  }

  return (
    <section
      ref={region}
      tabIndex={-1}
      aria-label={title}
      data-status={status}
      data-surface={camera ? 'ink' : undefined}
      className={cn(
        'fixed inset-0 z-(--z-fullscreen) focus:outline-hidden',
        camera ? 'bg-ink text-white' : 'bg-white text-ink',
      )}
    >
      <div inert={Boolean(result) || covered} className="flex h-full flex-col overflow-y-auto overscroll-contain">
        <div className="flex min-h-[calc(3.5rem+var(--safe-top))] shrink-0 flex-wrap items-center gap-x-3 px-3 pt-(--safe-top)">
          <IconButton
            glyph="close"
            label={t('close')}
            variant={camera ? 'white' : 'soft'}
            href={closeHref}
            prefetch={false}
          />
          <h1 className="line-clamp-2 min-w-0 flex-[1_1_8rem] text-body-strong wrap-break-word">{title}</h1>
          {camera && online && headerActions}
        </div>
        {body}
      </div>
      {result}
    </section>
  )
}

type Explained = { title: string; body?: ReactNode; again?: string }

/** Before the first start, and why there is no picture. `again`: a second try may help. */
function explain(status: ScannerStatus, labels: CouponScannerLabels, os?: InAppStatus['os']): Explained {
  switch (status) {
    case 'denied':
      return {
        title: labels.denied,
        body: (
          <>
            {os !== 'android' && <span className="block">{labels.deniedIphone}</span>}
            {os !== 'ios' && <span className="mt-2 block">{labels.deniedAndroid}</span>}
          </>
        ),
        again: labels.retry,
      }
    case 'busy':
      return { ...factAndAdvice(labels.busy), again: labels.retry }
    case 'failed':
      return { ...factAndAdvice(labels.failed), again: labels.retry }
    case 'noCamera':
      return factAndAdvice(labels.noCamera)
    case 'insecure':
      return factAndAdvice(labels.unsupported)
    default:
      return { title: labels.explainerTitle, body: labels.explainerBody, again: labels.allow }
  }
}

/** «Камера не найдена. Введи код вручную.»: the first sentence is the title. */
function factAndAdvice(text: string): Explained {
  const end = text.indexOf('. ') + 1
  return end > 0 ? { title: text.slice(0, end), body: text.slice(end + 1) } : { title: text }
}
