'use client'
import { useTranslations } from 'next-intl'
import { memo, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { QRCard } from '@/components/qr/qr-card'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { Glyph } from '@/components/ui/glyph'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { artSrc, type ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import { CARD_FLIP_MS, COUPON_CACHE_PREFIX, entrySource, GO_KEY_PREFIX, VIBRATE_OK } from '@/features/launch/config'
import { couponViewState } from '@/features/launch/state'
import { reportCouponTiming } from '@/features/launch/telemetry'
import { formatClock, formatClockSeconds, formatMoment, formatOtherDay } from '@/features/launch/time'
import type { CouponPage, CouponStatus, SavedCoupon } from '@/features/launch/types'
import { useWakeLock } from '@/lib/use-wake-lock'
import { CouponStateView } from './coupon-state'
import { SignOutButton } from './sign-out-button'
import { useCouponStatus } from './use-coupon-status'
import { useServerClock, type ServerClock } from './use-server-clock'

const USED_ART: ArtName = 'party'

type CouponCardProps = {
  data: CouponPage
  /** Right under the card while the coupon is good: «Получить купон в Telegram» (P7) */
  action?: ReactNode
}

/**
 * The student's coupon (docs/02 §5.7.8, docs/04 §5.10), white on violet: put it into `LaunchMoment`. It asks the database
 * whether it has been used and turns over by itself; it works without network as long as the page is open.
 */
export function CouponCard({ data, action }: CouponCardProps) {
  const { campaign, coupon } = data
  const clock = useServerClock(data.serverNow)
  const isOver = (endsAt: string | null) =>
    couponViewState({ status: 'active' }, { ...campaign.window, redeem_ends_at: endsAt }, clock.now()) === 'ended'
  const { status, redeemedAt, endsAt, offline } = useCouponStatus(data, isOver)
  const over = useSyncExternalStore(
    clock.subscribe,
    () => isOver(endsAt),
    () => data.state === 'ended',
  )
  const view = status !== 'active' ? status : over ? 'ended' : 'active'

  useWakeLock(view === 'active')
  const saved = useSavedCopy(data, status, endsAt)
  useTiming(data)

  // It happened in front of the holder: the card turns and the phone vibrates. A coupon that was used before just lies there.
  const [wasGood] = useState(coupon.status === 'active')
  const turns = wasGood && view === 'redeemed'
  // Its picture is there before the card turns, also on a crowded network. Kept, or the browser would ask for it again.
  const picture = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!wasGood) return
    picture.current = new Image()
    picture.current.src = artSrc(USED_ART)
  }, [wasGood])
  const felt = useRef(false)
  useEffect(() => {
    if (!turns || felt.current) return
    felt.current = true
    navigator.vibrate?.(VIBRATE_OK)
  }, [turns])

  return <CouponCardView {...{ data, action, view, endsAt, redeemedAt, offline, saved, turns, clock }} />
}

type CouponCardViewProps = CouponCardProps & {
  view: 'active' | 'redeemed' | 'ended' | 'void'
  endsAt: string | null
  redeemedAt: string | null
  /** What is shown is the copy on this phone */
  offline?: boolean
  /** The phone keeps a copy */
  saved?: boolean
  /** The used side comes with a turn */
  turns?: boolean
  clock: ServerClock
}

/** The card as it looks at one moment; `CouponCard` finds out which. By itself only for /dev/ui. */
export function CouponCardView({
  data,
  action,
  view,
  endsAt,
  redeemedAt,
  offline = false,
  saved = true,
  turns = false,
  clock,
}: CouponCardViewProps) {
  const t = useTranslations('launch.coupon')
  let body: ReactNode
  if (view === 'active') {
    body = (
      <>
        <ActiveCard data={data} until={formatMoment(endsAt, clock.now())} clock={clock} />
        {offline && <Tag tone="onViolet" glyph="wifi-off" label={t('offline')} data-testid="coupon-offline-banner" />}
        {action}
        <Advice saved={saved} />
        <SignOutButton slug={data.campaign.slug}>{t('notYou')}</SignOutButton>
      </>
    )
  } else {
    const time = view === 'redeemed' ? formatClock(redeemedAt) : formatMoment(endsAt, clock.now())
    body = (
      <CouponStateView
        state={view}
        values={{ ...data.values, time: time || null }}
        usedOn={(redeemedAt && formatOtherDay(redeemedAt, clock.now())) || undefined}
        picture={view === 'redeemed' ? <UsedCard data={data} time={time} turns={turns} /> : undefined}
      />
    )
  }

  return (
    // Everything in it may change while somebody looks elsewhere: a screen reader says what became of the coupon
    <div data-testid="coupon-card" data-status={view} aria-live="polite" className={COLUMN}>
      {body}
    </div>
  )
}

/**
 * While the coupon is read (`loading.tsx`): the card with empty lines. What stands below a good coupon is there unseen, so
 * that the card keeps its place on every screen; a used one has other words.
 */
export function CouponCardLoading({ action }: Pick<CouponCardProps, 'action'>) {
  const t = useTranslations('launch.coupon')
  const empty = '\u00a0'
  return (
    <div className={COLUMN}>
      <QRCard
        state="loading"
        size={264}
        header={
          <div className="flex flex-col items-center gap-1">
            <p className="text-small-strong text-muted">{t('title')}</p>
            <p className="text-body-strong">{empty}</p>
          </div>
        }
        code={empty}
        holder={empty}
        footer={
          <>
            <p className="text-label">{empty}</p>
            <p className="text-small">{empty}</p>
          </>
        }
        className={CARD}
      />
      <div className="invisible contents">
        {action}
        <Advice saved />
        <Button variant="ghost" tone="onViolet" disabled>
          {t('notYou')}
        </Button>
      </div>
    </div>
  )
}

const COLUMN = '@container flex w-full grow flex-col items-center gap-5 text-center md:grow-0'
const CARD = 'max-w-full @max-[14rem]:p-3' // very large text: the code keeps its size, the frame gives way

function Header({ data: { campaign, coupon }, title: Title }: { data: CouponPage; title: 'h1' | 'p' }) {
  const t = useTranslations('launch.coupon')
  return (
    <div className="flex w-full max-w-66 flex-col items-center gap-1">
      {coupon.isTest && (
        <StatusPill
          kind="campaign_mode"
          status="test"
          size="md"
          label={t('testRibbon')}
          data-testid="coupon-test-ribbon"
        />
      )}
      <Title className="text-small-strong text-muted">{t('title')}</Title>
      <p className="max-w-full text-body-strong wrap-break-word">{campaign.prize}</p>
    </div>
  )
}

function useWhose({ coupon }: CouponPage) {
  const t = useTranslations('launch.coupon')
  const { firstName, grade } = coupon.holder
  const halves = coupon.shortCode.split('-')
  return {
    code: (
      <>
        <span className="text-label tracking-normal text-muted">{t('codeLabel')}</span>{' '}
        {/* one line; with very large text its own, then two: without `wbr` nothing breaks before a digit */}
        <span data-testid="coupon-short-code" className="inline-block">
          {halves[0]}-<wbr />
          {halves[1]}
        </span>
      </>
    ),
    holder: <span data-testid="coupon-holder">{grade ? t('holder', { firstName, grade }) : firstName}</span>,
  }
}

/** `memo`: whatever happens around it, the code is never drawn anew under the camera of the volunteer. */
const ActiveCard = memo(function ActiveCard({
  data,
  until,
  clock,
}: {
  data: CouponPage
  until: string
  clock: ServerClock
}) {
  const { campaign, coupon, serverNow } = data
  const t = useTranslations('launch.coupon')
  const good = t('validUntil', { time: until, location: campaign.place })
  return (
    <QRCard
      size={264}
      svg={coupon.qrSvg}
      alt={t('qrAlt')}
      header={<Header data={data} title="h1" />}
      {...useWhose(data)}
      footer={
        <>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-label">
            <span data-testid="coupon-card-status" data-status="active" className="flex items-center gap-2">
              <span aria-hidden="true" className="size-2 rounded-full bg-success motion-safe:animate-pulse-soft" />
              {t('active')}
            </span>
            <Clock clock={clock} serverNow={serverNow} />
          </div>
          {/* one of the two may be missing: no «·» is left hanging */}
          <p className="max-w-66 text-small text-muted">{until ? good.replace(/[\s·]+$/, '') : campaign.place}</p>
        </>
      }
      className={CARD}
      data-testid="coupon-qr"
    />
  )
})

/** Tells a live screen from a photo at a glance; it proves nothing, the scanner decides. So it is not read out either. */
function Clock({ clock, serverNow }: { clock: ServerClock; serverNow: string }) {
  const time = useSyncExternalStore(
    clock.subscribe,
    () => formatClockSeconds(clock.now()),
    () => formatClockSeconds(serverNow),
  )
  return (
    <span aria-hidden="true" data-testid="coupon-clock" className="tabular-nums">
      {time}
    </span>
  )
}

function UsedCard({ data, time, turns }: { data: CouponPage; time: string; turns: boolean }) {
  const t = useTranslations('launch.coupon')
  return (
    <div className="max-w-full perspective-distant">
      <div
        style={turns ? { transitionDuration: `${CARD_FLIP_MS}ms` } : undefined}
        className={turns ? 'transition-transform ease-standard starting:rotate-y-90' : undefined}
      >
        <QRCard
          state="used"
          usedArt={USED_ART}
          usedAt={
            <span
              data-testid="coupon-card-status"
              data-status="redeemed"
              className="flex items-center justify-center gap-1"
            >
              <Glyph name="check" size={20} className="shrink-0" />
              {t('usedStamp', { time })}
            </span>
          }
          header={<Header data={data} title="p" />}
          {...useWhose(data)}
          className={CARD}
        />
      </div>
    </div>
  )
}

const STEPS: readonly { art: ArtName; text: 'step1' | 'step2' | 'step3' }[] = [
  { art: 'sneaker', text: 'step1' },
  { art: 'phone', text: 'step2' },
  { art: 'cake', text: 'step3' },
]

function Advice({ saved }: { saved: boolean }) {
  const t = useTranslations('launch.coupon')
  return (
    <>
      <p className="text-lead">{t('activeBody')}</p>
      <ol className="flex w-fit flex-col gap-2 text-left text-body">
        {STEPS.map(({ art, text }) => (
          <li key={text} className="flex items-center gap-3">
            <Art name={art} size={40} />
            {t(text)}
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2 text-label">
        <p>{t('singleUse')}</p>
        <p>{t('brightness')}</p>
        {saved && <p>{t('saved')}</p>}
        <p>{t('anyDevice', { brand: brand.name })}</p>
      </div>
    </>
  )
}

const never = () => () => {}
const canSave = () => {
  try {
    return window.localStorage !== null
  } catch {
    return false // blocked together with cookies
  }
}

/** The copy for a phone without network (docs/03 §11.4), kept as the coupon is now. `false`: no storage. */
function useSavedCopy({ campaign, coupon }: CouponPage, status: CouponStatus, endsAt: string | null): boolean {
  useEffect(() => {
    const copy: SavedCoupon = {
      ...coupon.offline,
      status,
      redeem_ends_at: endsAt,
      // A code that opens nothing any more is not shown again, neither here nor on the offline page
      qr_svg: status === 'active' ? coupon.offline.qr_svg : '',
      saved_at: new Date().toISOString(),
    }
    try {
      window.localStorage.setItem(COUPON_CACHE_PREFIX + campaign.slug, JSON.stringify(copy))
    } catch {
      // the card works, only not without network
    }
  }, [campaign.slug, coupon.offline, status, endsAt])
  return useSyncExternalStore(never, canSave, () => true)
}

/** How long it took from the QR on the big screen to this card: told once, by the phone that came through `/go/<slug>`. */
function useTiming({ campaign, coupon }: CouponPage) {
  useEffect(() => {
    try {
      const key = GO_KEY_PREFIX + campaign.slug
      const noted = window.localStorage.getItem(key)
      if (noted === null) return
      window.localStorage.removeItem(key) // before anything else, so that nothing tells it twice
      const { t0, src } = JSON.parse(noted) as { t0?: unknown; src?: unknown }
      if (typeof t0 !== 'number') return
      const ms = Math.round(Date.now() - t0)
      reportCouponTiming({ couponId: coupon.id, ms, src: entrySource(String(src)) }).catch(() => {})
    } catch {
      // storage is blocked, or something else is in this place
    }
  }, [campaign.slug, coupon.id])
}
