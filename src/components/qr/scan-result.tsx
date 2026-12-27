'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Glyph, type GlyphName } from '@/components/ui/glyph'
import { StatusPill } from '@/components/ui/status-pill'
import { brand } from '@/config/brand'
import { AUTO_RETURN_MS, VIBRATE_NOT_OK, VIBRATE_OK } from '@/features/launch/config'
import { screenFor, type RedeemRow, type ResultScreen } from '@/features/launch/scan-contract'
import { formatClock, formatMoment, formatOtherDay } from '@/features/launch/time'
import type { Instant } from '@/lib/almaty'
import { cn } from '@/lib/cn'
import { usePageVisible } from '@/lib/use-page-visible'
import { playScanSound } from './scan-sound'

type GreenScreen = Extract<ResultScreen, 'valid' | 'givenByYou'>
type Tone = 'success' | 'danger' | 'warning'

/** Green needs the whole answer of `redeem_coupon`; the other screens show what is known. */
type Answer =
  | { screen: GreenScreen; row: RedeemRow }
  | { screen: Exclude<ResultScreen, GreenScreen>; row: Partial<RedeemRow> | null }

export type ScanResultProps = Answer & {
  /** What is handed out, in the volunteer's language */
  prize: string
  /** The green screen goes back to the camera by itself after 2.5 s */
  autoReturn?: boolean
  /** Two notes in this moment (`qadam-pref:scan`): an iPhone does not vibrate */
  sound?: boolean
  /** Back to the camera: the button, or the end of the 2.5 s. Called once. */
  onDone: () => void
  /** When coupons are redeemed, ISO: «Купоны принимались до …», «Приём купонов начнётся в …» */
  startsAt?: string | null
  endsAt?: string | null
  /** What is of another day than this names the day as well */
  now: Instant
  /** «На главную» of somebody whose grant has ended */
  homeHref?: string
  /** `h1` where the result is the whole page */
  headingLevel?: 'h1' | 'h2'
}

const LOOK: Record<ResultScreen, { tone: Tone; glyph: GlyphName; testId: string }> = {
  valid: { tone: 'success', glyph: 'check-circle', testId: 'valid' },
  givenByYou: { tone: 'success', glyph: 'check-circle', testId: 'given-by-you' },
  used: { tone: 'danger', glyph: 'x-circle', testId: 'used' },
  unknown: { tone: 'danger', glyph: 'qr-off', testId: 'unknown' },
  registrationQr: { tone: 'danger', glyph: 'qr-off', testId: 'registration-qr' },
  void: { tone: 'danger', glyph: 'x-circle', testId: 'void' },
  closed: { tone: 'warning', glyph: 'clock', testId: 'closed' },
  noAccess: { tone: 'warning', glyph: 'lock', testId: 'no-access' },
  slowDown: { tone: 'warning', glyph: 'clock', testId: 'slow-down' },
}
const FILL: Record<Tone, string> = { success: 'bg-success', danger: 'bg-danger', warning: 'bg-warning' }

/**
 * 48/52 (docs/02 §7.27), and a step smaller only where the longest word would not fit: «действителен» and «аннулирован» stay
 * whole at 48 px on a phone of 360 px, «пайдаланылған» needs 40 px there. Hyphens are left for very large text.
 */
const headline = (title: string) =>
  cn(
    'w-full text-title-xl wrap-break-word',
    title.split(' ').some((word) => word.length > 12)
      ? '@max-[22.75rem]:text-title-l @max-[19rem]:text-title @max-[15.25rem]:text-heading @max-[10.5rem]:hyphens-auto'
      : '@max-[20.25rem]:text-title-l @max-[17rem]:text-title @max-[13.5rem]:text-heading @max-[9.25rem]:hyphens-auto',
  )

type Words = { title: string; sub?: string; details: (string | null | undefined)[] }

function useWords({ screen, row, prize, startsAt, endsAt, now }: ScanResultProps): Words {
  const t = useTranslations('launch.result')
  const common = useTranslations('common')
  const at = row?.redeemed_at ? formatClock(row.redeemed_at) : null
  const usedOn = row?.redeemed_at && formatOtherDay(row.redeemed_at, now)
  const firstName = row?.holder_first_name
  const grade = row?.holder_grade ? common('gradeLabel', { grade: row.holder_grade }) : null

  switch (screen) {
    case 'valid':
      return {
        title: t('validTitle'),
        sub: t('validSub', { prize }),
        details: [
          at && firstName && grade
            ? t('validMeta', { time: at, firstName, grade })
            : [at, firstName].filter(Boolean).join(' · '),
        ],
      }
    case 'givenByYou':
      return {
        title: t('mineTitle', { time: at ?? '' }),
        details: [t('mineBody'), [firstName, grade].filter(Boolean).join(' · ')],
      }
    case 'used':
      return {
        title: t('usedTitle'),
        sub: [
          at && (usedOn ? t('usedMetaOn', { date: usedOn, time: at }) : t('usedMeta', { time: at })),
          row?.redeemed_by_name && t('usedBy', { coordinator: row.redeemed_by_name }),
        ]
          .filter(Boolean)
          .join(' · '),
        details: [t('usedBody')],
      }
    case 'unknown':
      return { title: t('unknownTitle'), details: [t('unknownBody', { brand: brand.name })] }
    case 'registrationQr':
      return { title: t('unknownTitle'), details: [t('registrationQr')] }
    case 'void':
      return { title: t('voidTitle'), details: [t('voidBody')] }
    case 'closed':
      if (row?.reason === 'not_started') {
        const time = formatClock(startsAt)
        const date = startsAt && formatOtherDay(startsAt, now)
        return {
          title: t('notStartedTitle'),
          details: [time && (date ? t('notStartedOn', { date, time }) : t('notStartedBody', { time }))],
        }
      }
      if (row?.reason === 'stopped') return { title: t('closedTitle'), details: [t('stoppedBody')] }
      return { title: t('closedTitle'), details: [endsAt && t('closedEnded', { time: formatMoment(endsAt, now) })] }
    case 'noAccess':
      return {
        title: t('noAccessTitle'),
        details: [
          row?.reason === 'wrong_campaign'
            ? t('wrongCampaign')
            : row?.reason === 'self_redeem'
              ? t('selfRedeem')
              : t('noGrant'),
        ],
      }
    case 'slowDown':
      return { title: t('slowTitle'), details: [t('slowBody')] }
  }
}

/**
 * What a scan came to, over the whole phone (docs/02 §5.7.10, docs/04 §4.8): one colour, one sign, one sentence, no pattern
 * and no motion. Mount one per result, over the scanner; it takes the focus, vibrates once and is read out at once.
 */
export function ScanResult(props: ScanResultProps) {
  const { row, autoReturn = false, sound = false, homeHref = '/', headingLevel: Heading = 'h2' } = props
  // What was passed is not enough for green: the row itself has to say so
  const screen = props.screen === 'valid' || props.screen === 'givenByYou' ? screenFor(props.row) : props.screen
  const { tone, glyph, testId } = LOOK[screen]
  const { title, sub, details } = useWords({ ...props, screen, row } as ScanResultProps)
  const t = useTranslations('launch.result')
  const common = useTranslations('common')
  const titleId = useId()
  const root = useRef<HTMLDivElement>(null)
  const signalled = useRef(false)
  const left = useRef(false)

  const onDone = useEffectEvent(props.onDone)
  const returns = screen === 'valid' && autoReturn
  const visible = usePageVisible()
  useEffect(() => {
    // A phone that went dark in this moment shows the green again: nobody hands out a bun on a screen nobody has seen
    if (!returns || !visible) return
    const timer = setTimeout(() => {
      if (left.current) return
      left.current = true
      onDone()
    }, AUTO_RETURN_MS)
    return () => clearTimeout(timer)
  }, [returns, visible])

  const signal = useEffectEvent(() => {
    // Before anybody has touched the page a browser allows neither, and the console says so
    if (navigator.userActivation?.hasBeenActive === false) return
    navigator.vibrate?.(tone === 'success' ? VIBRATE_OK : [...VIBRATE_NOT_OK])
    if (sound) void playScanSound(tone === 'success' ? 'good' : 'bad')
  })
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('[data-scan-result-button]')?.focus({ preventScroll: true })
    if (signalled.current) return
    signalled.current = true
    signal()
  }, [])

  const button = {
    variant: 'white',
    block: true,
    'aria-describedby': titleId,
    'data-testid': 'scan-result-button',
    'data-scan-result-button': true,
  } as const

  return (
    <div
      ref={root}
      role="alert"
      data-testid={`scan-result-${testId}`}
      data-surface={tone}
      className={cn(
        '@container fixed inset-0 z-(--z-fullscreen) overflow-y-auto overscroll-contain text-white',
        FILL[tone],
      )}
    >
      <div className="mx-auto flex min-h-full w-full max-w-column flex-col items-center px-page pt-[calc(1.5rem+var(--safe-top))] text-center max-[389px]:px-page-sm">
        {row?.is_test && (
          <StatusPill kind="campaign_mode" status="test" size="md" label={t('test')} data-testid="scan-test-pill" />
        )}
        <div className="@container flex w-full flex-1 flex-col items-center justify-center gap-4 py-6">
          <Glyph name={glyph} width={120} height={120} className="shrink-0" />
          <Heading id={titleId} className={headline(title)}>
            {title}
          </Heading>
          {sub && <p className="max-w-full text-heading wrap-break-word">{sub}</p>}
          {details.map(
            (line) =>
              line && (
                <p key={line} className="max-w-full text-lead wrap-break-word">
                  {line}
                </p>
              ),
          )}
        </div>
        {/* in reach of the thumb also when large text makes the rest longer than the phone, but it never fills a small one */}
        <div
          className={cn(
            '@container sticky bottom-0 w-full pt-3 pb-[calc(1.5rem+var(--safe-bottom))] @max-[11rem]:static',
            '@max-[13rem]:*:px-3 @max-[13rem]:*:hyphens-auto',
            FILL[tone],
          )}
        >
          {screen === 'noAccess' && (row?.reason ?? 'no_grant') === 'no_grant' ? (
            <Button {...button} href={homeHref} prefetch={false}>
              {common('home')}
            </Button>
          ) : (
            <Button
              {...button}
              onClick={() => {
                if (left.current) return
                left.current = true
                props.onDone()
              }}
            >
              {tone !== 'success' ? (
                t('gotIt')
              ) : (
                <span className="flex items-center justify-center gap-2">
                  {returns && <Countdown key={String(visible)} />}
                  <span className="min-w-0">{t('next')}</span>
                </span>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

const STEPS = 5
const RADIUS = 8.75
const ROUND = 2 * Math.PI * RADIUS

/**
 * The ring on the button that runs empty (20 px, in the ink of the button: a white one could not be seen on white). Five
 * steps, joined to one movement where motion is welcome.
 */
function Countdown() {
  const [gone, setGone] = useState(1)
  useEffect(() => {
    const timer = setInterval(() => setGone((n) => Math.min(n + 1, STEPS)), AUTO_RETURN_MS / STEPS)
    return () => clearInterval(timer)
  }, [])
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden="true" className="shrink-0 -rotate-90">
      <circle cx={10} cy={10} r={RADIUS} fill="none" strokeWidth={2.5} className="stroke-ink/20" />
      <circle
        cx={10}
        cy={10}
        r={RADIUS}
        fill="none"
        strokeWidth={2.5}
        strokeDasharray={ROUND}
        strokeDashoffset={(ROUND * gone) / STEPS}
        style={{ transitionDuration: `${AUTO_RETURN_MS / STEPS}ms` }}
        className="stroke-ink transition-[stroke-dashoffset] ease-linear starting:[stroke-dashoffset:0]"
      />
    </svg>
  )
}
