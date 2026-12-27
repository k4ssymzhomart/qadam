'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ScanResult, type ScanResultProps } from '@/components/qr/scan-result'
import { wakeScanSound } from '@/components/qr/scan-sound'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { createClient } from '@/lib/supabase/client'
import { CHECKING_AFTER_MS, LATENCY_MAX_MS, SLOW_AFTER_MS } from '../config'
import { redeemWithRetry, type RedeemTimes } from '../redeem'
import { screenFor, type RedeemRow, type ResultScreen } from '../scan-contract'
import { useScanPrefs } from '../scan-prefs'
import { trackCouponScan } from '../telemetry'
import type { ScanCampaign } from '../types'

type Coupon = {
  /** What is handed out */
  prize: string
  /** Of the campaign. The page knows no more of it: the database names no campaign to somebody who only looks. */
  title: string
  /** Where this person may scan now; a campaign that was stopped is not among them */
  campaigns: readonly ScanCampaign[]
  /** The start page of the role */
  homeHref: string
  /** ISO, when the page was made */
  serverNow: string
}
type Shown = { screen: ResultScreen; row: Partial<RedeemRow> | null; times?: RedeemTimes | null }

const byTitle = ({ title, campaigns }: Coupon) => campaigns.find((campaign) => campaign.title === title)
const scanHref = (campaign: ScanCampaign | undefined) => (campaign ? `/scan?c=${campaign.slug}` : '/scan')

/**
 * The result over the whole phone, as this phone shows it in the scanner. It goes on there, after green by itself: this
 * address is of one coupon only.
 */
function Result({ shown: { screen, row, times }, coupon }: { shown: Shown; coupon: Coupon }) {
  const router = useRouter()
  const { autoReturn, sound } = useScanPrefs()
  const campaign = coupon.campaigns.find(({ id }) => id === row?.campaign_id) ?? byTitle(coupon)
  const result = {
    screen,
    row,
    prize: coupon.prize,
    ...times,
    now: coupon.serverNow,
    autoReturn,
    sound,
    homeHref: coupon.homeHref,
    headingLevel: 'h1',
    onDone: () => router.replace(scanHref(campaign)),
  } as ScanResultProps // `ScanResult` looks at the row once more before it turns green
  return <ScanResult {...result} />
}

/** Used (`redeemedAt`) or void before anybody has asked: the red screen at once, without a question (docs/04 §4.6). */
export function CouponIsOver({ redeemedAt, ...coupon }: Coupon & { redeemedAt: string | null }) {
  const row = { redeemed_at: redeemedAt, is_test: byTitle(coupon)?.isTest }
  return <Result shown={{ screen: redeemedAt ? 'used' : 'void', row }} coupon={coupon} />
}

const ShowResult = createContext<(shown: Shown) => void>(() => {})

/** Around the page with `RedeemCoupon`: the result takes its place, so nothing stays behind it that a keyboard could reach. */
export function RedeemPage({ children, ...coupon }: Coupon & { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null)
  if (!shown) return <ShowResult value={setShown}>{children}</ShowResult>
  return (
    <main id="main">
      <Result shown={shown} coupon={coupon} />
    </main>
  )
}

/**
 * «Погасить» for a coordinator who has read the code with the camera of the phone (P6-S11): the question and the screens of
 * the scanner. Opening the page asks nothing, the tap does.
 */
export function RedeemCoupon({ token, ...coupon }: Coupon & { token: string }) {
  const t = useTranslations('launch.couponInfo')
  const scan = useTranslations('launch.scan')
  const auth = useTranslations('auth')
  const show = useContext(ShowResult)
  const [sheet, setSheet] = useState<'noAnswer' | 'signedOut' | null>(null)
  const [asking, setAsking] = useState(false)
  const slowness = useSlowness(asking)
  const { sound } = useScanPrefs()
  const here = useRef<AbortController | null>(null)
  useEffect(() => {
    const visit = new AbortController()
    here.current = visit
    return () => visit.abort()
  }, [])

  async function ask() {
    const visit = here.current?.signal
    if (asking || !visit) return
    if (sound) wakeScanSound() // in the tap: the answer comes too late for it
    setAsking(true)
    const answer = await redeemWithRetry(createClient(), token, { signal: visit })
    if (visit.aborted) return
    setAsking(false)
    if (answer.kind === 'timeout') return setSheet('noAnswer')
    if (answer.kind === 'signedOut') return setSheet('signedOut')
    if (answer.kind === 'rateLimited') return show({ screen: 'slowDown', row: null })
    const { row, ms, times } = answer
    show({ screen: screenFor(row), row, times })
    // Both are for the numbers of the campaign: nobody waits for them here, and one that fails is missing there
    const latencyMs = Math.min(ms, LATENCY_MAX_MS)
    void createClient()
      .rpc('report_scan_latency', { p_scan_ref: row.scan_ref, p_ms: latencyMs })
      .then(undefined, () => {})
    trackCouponScan({ result: row.result, redeemedByMe: row.redeemed_by_me, latencyMs }).catch(() => {})
  }

  const progress = (
    <p role="status" className="min-h-5 text-center text-label text-muted">
      {slowness && scan(slowness)}
    </p>
  )
  const scanner = scanHref(byTitle(coupon))
  const close = () => setSheet(null)
  return (
    <>
      <Button block loading={asking && !sheet} onClick={() => void ask()} data-testid="coupon-info-redeem">
        {t('redeem')}
      </Button>
      {!sheet && progress}
      <Button variant="ghost" block href={scanner}>
        {t('openScanner')}
      </Button>
      <Sheet
        open={sheet === 'noAnswer'}
        onClose={close}
        dismissible={!asking}
        title={scan('timeoutTitle')}
        description={scan('timeoutBody')}
        footer={
          <>
            <Button block loading={asking} onClick={() => void ask()} data-testid="scan-retry">
              {scan('retryCheck')}
            </Button>
            <Button variant="ghost" block disabled={asking} onClick={close}>
              {scan('cancel')}
            </Button>
          </>
        }
        data-testid="scan-timeout-sheet"
      >
        {progress}
      </Sheet>
      <Sheet
        open={sheet === 'signedOut'}
        onClose={close}
        dismissible={false}
        title={scan('signedOutTitle')}
        description={scan('signedOutBody')}
        footer={
          // Back to the scanner and never to this address, which holds the token
          <Button block href={`/login?next=${encodeURIComponent(scanner)}`} prefetch={false}>
            {auth('signIn')}
          </Button>
        }
        data-testid="scan-signed-out-sheet"
      />
    </>
  )
}

/** A quick answer needs no word in between (docs/04 §5.9): `checking` after 300 ms, `slow` after 4 s */
function useSlowness(asking: boolean): 'checking' | 'slow' | null {
  const [slowness, setSlowness] = useState<'checking' | 'slow' | null>(null)
  useEffect(() => {
    if (!asking) return
    const timers = [
      setTimeout(() => setSlowness('checking'), CHECKING_AFTER_MS),
      setTimeout(() => setSlowness('slow'), SLOW_AFTER_MS),
    ]
    return () => {
      timers.forEach(clearTimeout)
      setSlowness(null)
    }
  }, [asking])
  return slowness
}
