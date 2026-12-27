'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useServerClock } from '@/components/launch/use-server-clock'
import { useOnline } from '@/components/pwa/use-online'
import { ConnectionChip } from '@/components/qr/connection-chip'
import { ScanResult, type ScanResultProps } from '@/components/qr/scan-result'
import { wakeScanSound } from '@/components/qr/scan-sound'
import { ScannerView } from '@/components/qr/scanner-view'
import { useCouponLabels } from '@/components/qr/use-coupon-labels'
import { createDeduper } from '@/components/qr/use-qr-scanner'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { toMs } from '@/lib/almaty'
import { usePolling } from '@/lib/polling'
import { createClient } from '@/lib/supabase/client'
import {
  CHECKING_AFTER_MS,
  COORDINATOR_POLL_MS,
  DEDUPE_MS,
  LATENCY_MAX_MS,
  REDEEM_TIMEOUT_MS,
  SLOW_AFTER_MS,
} from '../config'
import { redeemWithRetry, type RedeemTimes } from '../redeem'
import { readScan, screenFor, type RedeemRow, type ResultScreen } from '../scan-contract'
import { useScanPrefs } from '../scan-prefs'
import { coordinatorStats } from '../stats'
import { trackCouponScan } from '../telemetry'
import type { CoordinatorStats, ScanCampaign } from '../types'
import { ManualEntrySheet, Progress } from './manual-entry-sheet'
import { ScanSettingsSheet } from './scan-settings-sheet'
import { ShiftSheet, type RecentScan } from './shift-sheet'

type CouponScannerProps = {
  /** The one whose numbers are shown */
  campaign: ScanCampaign
  /** All that this person may scan: a coupon of any of them is redeemed here, with its own prize on the green screen */
  campaigns: readonly ScanCampaign[]
  /** The way out: the start page of the role */
  homeHref: string
  /** ISO, when the page was made */
  serverNow: string
  /** What else this person may do here, a link */
  elsewhere?: ReactNode
}

/** `from`: `performance.now()` when the code was read or «Проверить» was pressed */
type Question = { value: string; from: number; typed: boolean }
type Shown = {
  id: number
  at: Date
  screen: ResultScreen
  row: RedeemRow | null
  value: string | null
  from: number
  times?: RedeemTimes | null
}
type OpenSheet = 'manual' | 'noAnswer' | 'signedOut' | 'shift' | 'settings'

/** The list in «Моя смена» is for a look at what just happened */
const RECENT_AT_MOST = 50

/**
 * The buffet's scanner (docs/04 §4.7, §5.9): one code, one question to the database, one screen. Everything green comes from
 * a row that `redeem_coupon` has answered. While a question is open nothing else is asked, so that no answer is ever taken
 * for the one to the next code; no network is a pause and not a queue.
 */
export function CouponScanner({ campaign, campaigns, homeHref, serverNow, elsewhere }: CouponScannerProps) {
  const t = useTranslations('launch.scan')
  const shift = useTranslations('launch.shift')
  const auth = useTranslations('auth')
  const labels = useCouponLabels()
  const clock = useServerClock(serverNow)
  const online = useOnline()
  const { sound, autoReturn } = useScanPrefs()

  const [shown, setShown] = useState<Shown | null>(null)
  const [sheet, setSheet] = useState<OpenSheet | null>(null)
  const [asked, setAsked] = useState<Question | null>(null)
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const [connection, setConnection] = useState<{ ms: number | null; failed: boolean }>({ ms: null, failed: false })
  const [recent, setRecent] = useState<RecentScan[]>([])
  const [stats, setStats] = useState<CoordinatorStats | null>(null)

  const [dedupe] = useState(() => createDeduper(DEDUPE_MS))
  const busy = useRef(false) // two codes in one frame arrive before the next render
  const count = useRef(0)
  const here = useRef<AbortController | null>(null)
  useEffect(() => {
    const visit = new AbortController()
    here.current = visit
    return () => visit.abort()
  }, [])

  function show(
    screen: ResultScreen,
    row: RedeemRow | null,
    { value, from }: { value: string | null; from: number },
    times?: RedeemTimes | null,
  ) {
    const id = ++count.current
    const at = clock.now()
    // Only what the numbers of this campaign count: neither a coupon of another one nor a test after it went live
    const counts = row?.campaign_id === campaign.id && row.is_test === campaign.isTest && row.redeemed_by_me
    const scan: RecentScan = { id, at, screen, countedAt: counts ? row.redeemed_at : null }
    setRecent((scans) => [scan, ...scans].slice(0, RECENT_AT_MOST))
    setSheet(null)
    setShown({ id, at, screen, row, value, from, times })
  }

  async function ask(question: Question) {
    const visit = here.current?.signal
    if (busy.current || !visit) return
    busy.current = true
    setAsked(question)
    setAsking(true)
    const answer = await redeemWithRetry(createClient(), question.value, { signal: visit })
    if (visit.aborted) return
    busy.current = false
    setAsking(false)
    switch (answer.kind) {
      case 'row': {
        const screen = screenFor(answer.row)
        setConnection({ ms: answer.ms, failed: false })
        if (question.typed && screen !== 'unknown') setTyped('') // a mistyped letter can still be corrected
        return show(screen, answer.row, question, answer.times)
      }
      case 'rateLimited':
        return show('slowDown', null, question)
      case 'timeout':
        setConnection(({ ms }) => ({ ms, failed: true }))
        return setSheet('noAnswer')
      case 'signedOut':
        return setSheet('signedOut')
    }
  }

  /** `typed`: the button was pressed, so it is asked even when the same code was there a moment ago */
  async function take(text: string, typed = false) {
    if (busy.current) return
    const from = performance.now()
    const scan = readScan(text)
    if ('screen' in scan) show(scan.screen, null, { value: null, from })
    else if (typed || dedupe.take(scan.value)) await ask({ value: scan.value, from, typed })
  }

  function closeResult() {
    if (shown?.value) dedupe.handled(shown.value)
    setShown(null)
  }

  // Both are for the numbers of the campaign: nobody waits for them here, and one that fails is missing there
  const reported = useRef(0)
  useEffect(() => {
    if (!shown?.row || reported.current === shown.id) return
    reported.current = shown.id
    const { scan_ref, result, redeemed_by_me } = shown.row
    const ms = Math.min(Math.round(performance.now() - shown.from), LATENCY_MAX_MS)
    void createClient()
      .rpc('report_scan_latency', { p_scan_ref: scan_ref, p_ms: ms })
      .then(undefined, () => {})
    trackCouponScan({ result, redeemedByMe: redeemed_by_me, latencyMs: ms }).catch(() => {})
  }, [shown])

  const refresh = usePolling(
    async () => {
      const { data } = await createClient()
        .rpc('campaign_live_stats', { p_campaign_id: campaign.id })
        .abortSignal(AbortSignal.timeout(REDEEM_TIMEOUT_MS)) // in a crowd some answers never come
      const now = coordinatorStats(data)
      if (now) setStats(now) // else the last numbers stay: the next scan says whether the grant has ended
    },
    online && sheet !== 'signedOut' ? COORDINATOR_POLL_MS : null,
  )
  const numbers = stats && withMine(stats, recent)

  useEffect(() => {
    if (!sound) return
    document.addEventListener('click', wakeScanSound, true)
    return () => document.removeEventListener('click', wakeScanSound, true)
  }, [sound])

  // A decoded code has its line over the picture; a typed or repeated one in the sheet where the button was pressed
  const slowness = useSlowness(asking && sheet !== null)
  const close = () => setSheet(null)
  /** Without network the pause is what counts; the sheet is there again afterwards */
  const isOpen = (name: OpenSheet) => online && sheet === name
  const progressIn = (name: OpenSheet) => isOpen(name) && slowness && t(slowness === 'slow' ? 'slow' : 'checking')

  const own = campaigns.find(({ id }) => id === shown?.row?.campaign_id)
  const result =
    shown &&
    ({
      screen: shown.screen,
      row: shown.row, // `ScanResult` looks at it once more before it turns green
      prize: own?.prize ?? shown.row?.campaign_title ?? campaign.prize,
      ...shown.times,
      now: shown.at,
      autoReturn,
      sound,
      homeHref,
      onDone: closeResult,
    } as ScanResultProps)

  return (
    <>
      <ScannerView
        mode="coupon"
        title={campaign.title}
        labels={labels}
        closeHref={homeHref}
        reading={sheet === null}
        onDecode={(text) => take(text)}
        onManual={() => setSheet('manual')}
        headerActions={<ConnectionChip {...connection} />}
        counters={numbers && t('counters', { issued: numbers.issued, mine: numbers.my_redeemed })}
        footer={
          <>
            <IconButton
              glyph="users"
              label={shift('title')}
              variant="soft"
              aria-haspopup="dialog"
              onClick={() => {
                refresh()
                setSheet('shift')
              }}
              data-testid="scan-shift-open"
            />
            <IconButton
              glyph="settings"
              label={t('settings')}
              variant="soft"
              aria-haspopup="dialog"
              onClick={() => setSheet('settings')}
              data-testid="scan-settings-open"
            />
          </>
        }
        elsewhere={elsewhere}
        result={result && <ScanResult key={shown.id} {...result} />}
      />
      {/* Gone at once when there is a result: a sheet that slides away over it would hide the colour and take its focus */}
      {!shown && (
        <>
          <ManualEntrySheet
            open={isOpen('manual')}
            onClose={close}
            code={typed}
            onCodeChange={setTyped}
            busy={asking}
            progress={progressIn('manual')}
            onSubmit={(code) => void take(code, true)}
          />
          <Sheet
            open={isOpen('noAnswer')}
            onClose={close}
            dismissible={!asking}
            title={t('timeoutTitle')}
            description={t('timeoutBody')}
            footer={
              <>
                <Button block loading={asking} onClick={() => asked && void ask(asked)} data-testid="scan-retry">
                  {t('retryCheck')}
                </Button>
                <Button variant="ghost" block disabled={asking} onClick={close}>
                  {t('cancel')}
                </Button>
              </>
            }
            data-testid="scan-timeout-sheet"
          >
            <Progress>{progressIn('noAnswer')}</Progress>
          </Sheet>
          <Sheet
            open={isOpen('signedOut')}
            onClose={close}
            dismissible={false}
            title={t('signedOutTitle')}
            description={t('signedOutBody')}
            footer={
              <Button block href={`/login?next=${encodeURIComponent(`/scan?c=${campaign.slug}`)}`} prefetch={false}>
                {auth('signIn')}
              </Button>
            }
            data-testid="scan-signed-out-sheet"
          />
          <ShiftSheet open={isOpen('shift')} onClose={close} stats={numbers} recent={recent} />
          <ScanSettingsSheet open={isOpen('settings')} onClose={close} elsewhere={elsewhere} />
        </>
      )}
    </>
  )
}

/** My own redemptions since the numbers were counted, each once: the next count has them (docs/04 §5.9, rule 9). */
function withMine(stats: CoordinatorStats, recent: readonly RecentScan[]): CoordinatorStats {
  const since = toMs(stats.server_time)
  const more = new Set(recent.flatMap(({ countedAt }) => (countedAt && toMs(countedAt) > since ? [countedAt] : [])))
    .size
  return { ...stats, my_redeemed: stats.my_redeemed + more, redeemed: stats.redeemed + more }
}

/** A quick answer needs no word in between (docs/04 §5.9): `checking` after 300 ms, `slow` after 4 s */
function useSlowness(waiting: boolean): 'checking' | 'slow' | null {
  const [slowness, setSlowness] = useState<'checking' | 'slow' | null>(null)
  useEffect(() => {
    if (!waiting) return
    const timers = [
      setTimeout(() => setSlowness('checking'), CHECKING_AFTER_MS),
      setTimeout(() => setSlowness('slow'), SLOW_AFTER_MS),
    ]
    return () => {
      timers.forEach(clearTimeout)
      setSlowness(null)
    }
  }, [waiting])
  return slowness
}
