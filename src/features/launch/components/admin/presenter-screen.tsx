'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { QrSvg } from '@/components/qr/qr-svg'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { LiveCounter } from '@/components/ui/live-counter'
import { Logo } from '@/components/ui/logo'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { ProgressBar } from '@/components/ui/progress-bar'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { StatusPill } from '@/components/ui/status-pill'
import { cn } from '@/lib/cn'
import { usePolling } from '@/lib/polling'
import type { Json } from '@/lib/supabase/types'
import { useWakeLock } from '@/lib/use-wake-lock'
import { PRESENTER_POLL_MS, TOAST_FOR_MS, TOASTS_AT_MOST } from '../../config'
import { readPresenterWords } from '../../presenter-actions'
import { liveStats, presenterStats } from '../../stats'
import type { Presenter, PresenterStats } from '../../types'
import type { PresenterWords } from './presenter-words'
import { TypedAddress } from './typed-address'
import { useLiveStats } from './use-live-stats'

/** Only what the hall may see leaves the answer: counts, no coordinators (docs/04 §4.1). */
const read = (data: Json | null): PresenterStats | null => {
  const stats = liveStats(data)
  return stats && presenterStats(stats)
}

/** Beside the numbers there is room for three lines of the largest size, of about 13 letters each. */
function isShort(headline: string): boolean {
  const lines = headline.split(' ').reduce<string[]>((all, word) => {
    const longer = [all.at(-1), word].filter(Boolean).join(' ')
    return longer.length > 13 ? [...all, word] : [...all.slice(0, -1), longer]
  }, [])
  return lines.length <= 3
}

type PresenterScreenProps = { presenter: Presenter; words: PresenterWords }

/**
 * The big screen (docs/02 §7.29, docs/04 §4.1) [L1]. It stands for hours and nobody reloads it, so it never reads the whole
 * page again: without a network that would end on a page of the browser.
 */
export function PresenterScreen({ presenter, words: first }: PresenterScreenProps) {
  const t = useTranslations('launch.screen')
  const { toasts, compare } = useNews()
  const { words, readAgain } = useWords(presenter.slug, first)
  const { stats, stale } = useLiveStats(presenter.id, {
    every: PRESENTER_POLL_MS,
    first: presenter.stats,
    read,
    onAnswer: (now, before) => {
      compare(now, before)
      if (before && now.state !== before.state) readAgain()
    },
  })
  const { qrOnly, numbers } = useKeys()
  const idle = useIdle()
  useWakeLock(true)

  const state = stats?.state ?? presenter.state
  const isTest = stats ? stats.mode === 'test' : presenter.isTest
  const headline = words.headline[state]
  const title = (size: string, text: string) => (
    <h1 className={size} data-testid="presenter-state" data-state={state}>
      {text}
    </h1>
  )
  const second = (
    <p lang={words.second.locale} className="text-heading">
      {words.second.headline[state]}
    </p>
  )
  const pill = (
    <StatusPill
      kind="campaign_mode"
      status={isTest ? 'test' : 'live'}
      label={t(isTest ? 'test' : 'live')}
      size="md"
      data-testid="presenter-mode"
    />
  )
  const qr = (
    <div className="@container-size flex aspect-square min-h-0 items-center justify-center landscape:aspect-auto landscape:flex-1">
      <div className="relative size-[min(100cqw,100cqh)] overflow-hidden rounded-sheet bg-white">
        <QrSvg
          svg={presenter.qrSvg}
          alt={t('qrAlt')}
          className={cn(state === 'out_of_stock' && 'opacity-30')}
          data-testid="presenter-qr"
        />
        {state === 'out_of_stock' && (
          <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-card bg-white p-6 text-center text-title-l text-ink">
            {headline}
          </p>
        )}
      </div>
    </div>
  )

  if (state === 'stopped' || state === 'not_found')
    return (
      <Surface idle={idle} violet>
        <RepsPattern scale="lg" quiet="center" />
        <div className="m-auto flex flex-col items-center gap-6 p-12 text-center">
          <Logo tone="light" size="lg" />
          {title('text-display-xl', headline)}
          {second}
          {words.sub[state] && <p className="text-lead">{words.sub[state]}</p>}
          {isTest && pill}
        </div>
      </Surface>
    )

  if (qrOnly)
    return (
      <Surface idle={idle} violet>
        <RepsPattern scale="lg" quiet="bottom" />
        <div className="flex min-w-0 flex-1 flex-col gap-4 p-8 text-center">
          {qr}
          {title('text-title-l', state === 'open' ? t('cameraHint') : headline)}
        </div>
        {isTest && <div className="absolute top-8 right-8">{pill}</div>}
      </Surface>
    )

  return (
    <Surface idle={idle}>
      <div
        data-surface="violet"
        className="relative isolate flex min-w-0 shrink-0 flex-col gap-4 overflow-hidden bg-violet p-8 text-center text-white"
      >
        <RepsPattern scale="lg" quiet="bottom" />
        {qr}
        <div className="flex flex-col gap-1">
          <p className="text-lead">{t('urlHint')}</p>
          <p className="text-title-l" data-testid="presenter-address">
            <TypedAddress address={presenter.address} />
          </p>
          <p className="text-lead">{t('wifiHint')}</p>
        </div>
      </div>

      <div className="@container flex min-w-0 shrink-0 flex-col justify-between gap-3 px-8 py-10 lg:px-12 landscape:overflow-y-auto">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Logo size="md" className="min-[100rem]:hidden" />
          <Logo size="lg" className="hidden min-[100rem]:inline-flex" />
          <PartnerSeals partners={presenter.partners} size={presenter.partners.length > 2 ? 32 : 48} />
          <span className="ml-auto">{pill}</span>
        </div>
        <div className="flex flex-col gap-3">
          {title(
            cn('text-title-l @min-[33rem]:text-title-xl', isShort(headline) && '@min-[33rem]:text-display-xl'),
            headline,
          )}
          <div className="text-muted">{second}</div>
          {words.sub[state] && <p className="text-lead text-muted">{words.sub[state]}</p>}
        </div>
        {numbers && <Numbers stats={stats} stale={stale} redeemed={words.redeemed} />}
        <div className="relative flex items-center justify-between gap-6">
          {/* Over the last line and not on it: at the busiest hour they come one after another, and it says until when and where */}
          <ul
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-full mb-3 flex flex-wrap-reverse justify-end gap-2"
          >
            {toasts.map(({ id, kind }) => (
              <li
                key={id}
                data-testid={`presenter-toast-${kind}`}
                className={cn(
                  'animate-fade-in rounded-full px-6 py-3 text-heading',
                  kind === 'redeemed' ? 'bg-ink text-white' : 'bg-danger-soft text-danger-ink',
                )}
              >
                {t(kind === 'redeemed' ? 'toastRedeemed' : 'toastBlocked')}
              </li>
            ))}
          </ul>
          <p className="text-lead text-muted">{words.footer}</p>
          <LanguageSwitcher
            variant="compact"
            side="top"
            align="end"
            className={cn(
              '-my-2 transition-opacity duration-(--dur-fast)',
              idle && 'opacity-0 focus-within:opacity-100',
            )}
          />
        </div>
      </div>
    </Surface>
  )
}

/** Halves. On an old projector (4:3) the left one is wider, so that the QR keeps its 65 % of the height. */
const COLUMNS =
  'flex flex-col bg-white portrait:overflow-y-auto landscape:grid landscape:grid-cols-[max(50%,calc(65vh+4rem))_minmax(0,1fr)]'

/** It covers the shell. `data-presenter`: every size grows with the projector (globals.css). */
function Surface({ idle, violet, children }: { idle: boolean; violet?: boolean; children: ReactNode }) {
  return (
    <div
      data-presenter
      data-surface={violet ? 'violet' : undefined}
      data-testid="presenter-screen"
      className={cn(
        'fixed inset-0 isolate z-(--z-fullscreen) overflow-hidden text-ink',
        violet ? 'flex bg-violet text-white' : COLUMNS,
        idle && 'cursor-none',
      )}
    >
      {children}
    </div>
  )
}

type NumbersProps = { stats: PresenterStats | null; stale: boolean; redeemed: string }

function Numbers({ stats, stale, redeemed }: NumbersProps) {
  const t = useTranslations('launch.screen')
  const { max = null, remaining = null } = stats ?? {}
  return (
    <div className="flex flex-col gap-3">
      {stale && (
        <p className="flex items-center gap-3 text-heading text-warning-ink" data-testid="presenter-stale">
          <span aria-hidden="true" className="size-4 shrink-0 rounded-full bg-warning" />
          {t('stale')}
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-x-6 gap-y-3 @min-[33rem]:flex-nowrap">
        <LiveCounter
          size="title-xl"
          aria-live="off"
          value={stats?.new_accounts ?? null}
          label={t('registered')}
          data-testid="presenter-counter-registered"
        />
        <div className="flex flex-col gap-2">
          <LiveCounter
            size="title-xl"
            aria-live="off"
            value={stats?.issued ?? null}
            label={t('issued')}
            data-testid="presenter-counter-issued"
          />
          {stats && max !== null && remaining !== null && (
            <>
              <ProgressBar value={stats.issued} max={max} label={t('issued')} />
              <p className="text-lead text-muted tabular-nums">{t('remaining', { n: remaining })}</p>
            </>
          )}
        </div>
        <LiveCounter
          size="title-xl"
          aria-live="off"
          value={stats?.redeemed ?? null}
          label={redeemed}
          data-testid="presenter-counter-redeemed"
        />
      </div>
    </div>
  )
}

const WORDS_EVERY_MS = 60_000

function useWords(slug: string, first: PresenterWords) {
  const [read, setRead] = useState({ first, words: first })
  /** Something has changed: an answer that was asked for before is already old */
  const changed = useRef(false)
  const ask = usePolling(async () => {
    do {
      changed.current = false
      const words = await readPresenterWords(slug)
      if (words) setRead({ first, words })
    } while (changed.current)
  }, WORDS_EVERY_MS)
  const readAgain = () => {
    changed.current = true
    ask()
  }
  // Another language brings a new `first`
  return { words: read.first === first ? read.words : first, readAgain }
}

type News = { id: number; kind: 'redeemed' | 'blocked' }

/** What has happened between two answers, for two seconds. Numbers that were set back are no news. */
function useNews() {
  const [toasts, setToasts] = useState<News[]>([])
  const last = useRef(0)
  const compare = (now: PresenterStats, before: PresenterStats | null) => {
    if (!before || now.mode !== before.mode) return
    const times = (n: number, kind: News['kind']): News[] =>
      Array.from({ length: Math.min(Math.max(n, 0), TOASTS_AT_MOST) }, () => ({ id: ++last.current, kind }))
    // Coupons that were given out go first when there is no room for everything
    const news = [
      ...times(now.blocked_repeats - before.blocked_repeats, 'blocked'),
      ...times(now.redeemed - before.redeemed, 'redeemed'),
    ].slice(-TOASTS_AT_MOST)
    if (news.length === 0) return
    setToasts((all) => [...all, ...news].slice(-TOASTS_AT_MOST))
    setTimeout(() => setToasts((all) => all.filter((one) => !news.includes(one))), TOAST_FOR_MS)
  }
  return { toasts, compare }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    // an iPhone has no such thing: the page fills the window anyway
  }
}

/** F the whole screen, Q only the QR, C without numbers: by their place on the keyboard, whatever language it writes. */
function useKeys() {
  const [qrOnly, setQrOnly] = useState(false)
  const [numbers, setNumbers] = useState(true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyF') void toggleFullscreen()
      if (e.code === 'KeyQ') setQrOnly((on) => !on)
      if (e.code === 'KeyC') setNumbers((on) => !on)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return { qrOnly, numbers }
}

const IDLE_AFTER_MS = 4_000

/** Nobody moves the mouse: the arrow and the language button leave the picture. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), IDLE_AFTER_MS)
    const wake = () => {
      setIdle(false)
      clearTimeout(timer)
      timer = setTimeout(() => setIdle(true), IDLE_AFTER_MS)
    }
    const signs = ['pointermove', 'pointerdown', 'keydown'] as const
    for (const sign of signs) window.addEventListener(sign, wake)
    return () => {
      clearTimeout(timer)
      for (const sign of signs) window.removeEventListener(sign, wake)
    }
  }, [])
  return idle
}
