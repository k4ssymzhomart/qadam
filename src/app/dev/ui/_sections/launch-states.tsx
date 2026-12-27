'use client'

import { useRef, type ReactNode } from 'react'
import { CouponCardView } from '@/components/launch/coupon-card'
import { useServerClock } from '@/components/launch/use-server-clock'
import { ConnectionChip } from '@/components/qr/connection-chip'
import { CouponScannerLayout } from '@/components/qr/coupon-scanner-view'
import { ScanResult, type ScanResultProps } from '@/components/qr/scan-result'
import { useCouponLabels } from '@/components/qr/use-coupon-labels'
import type { QrScanner } from '@/components/qr/use-qr-scanner'
import { IconButton } from '@/components/ui/icon-button'
import type { InAppStatus } from '@/features/launch/inapp'
import type { CouponPage, CouponStateName } from '@/features/launch/types'
import { couponPage, minutes, redeemRow } from './launch-samples'

// Every state of the launch parts under its name, for /dev/ui. Sample copy is hard-coded here only.

type CardProps = Parameters<typeof CouponCardView>[0]
type CardState = Pick<CardProps, 'view'> & Partial<Omit<CardProps, 'clock'>>

export function SampleCard({ data = couponPage(), ...state }: CardState) {
  const clock = useServerClock(data.serverNow)
  return (
    <CouponCardView
      data={data}
      endsAt={data.campaign.window.redeem_ends_at}
      redeemedAt={data.coupon.redeemedAt}
      clock={clock}
      {...state}
    />
  )
}

const LONG: CouponPage = couponPage({
  campaign: {
    prize: 'Бір позиция: тоқаш пен жеміс шырыны немесе құрғақ жемістер қоспасы',
    place: 'Мектептің бірінші қабатындағы асхана, негізгі кіреберістің оң жағы',
    isTest: true,
  },
  coupon: { isTest: true, holder: { firstName: 'Абдурахмангазы', grade: '11 «Физика-математика» сыныбы' } },
})
export const REDEEMED_AT = '2026-12-28T06:04:12.000Z'

export const CARDS: Record<string, CardState> = {
  active: { view: 'active' },
  offline: { view: 'active', offline: true },
  test: { view: 'active', data: couponPage({ campaign: { isTest: true }, coupon: { isTest: true } }) },
  long: { view: 'active', data: LONG, offline: true },
  bare: {
    view: 'active',
    saved: false,
    data: couponPage({
      campaign: { place: '', window: { ...couponPage().campaign.window, redeem_ends_at: null } },
      coupon: { holder: { firstName: 'Аружан', grade: null } },
    }),
  },
  redeemed: { view: 'redeemed', redeemedAt: REDEEMED_AT },
  redeemedLong: { view: 'redeemed', redeemedAt: REDEEMED_AT, data: LONG },
  redeemedBefore: { view: 'redeemed', redeemedAt: '2026-12-26T06:04:12.000Z' },
  ended: { view: 'ended' },
  void: { view: 'void' },
}

export const STATES: CouponStateName[] = [
  'not_started',
  'issuing',
  'out_of_stock',
  'paused',
  'issuing_ended',
  'not_found',
  'not_eligible',
  'duplicate',
  'blocked',
  'confirm',
  'telegram',
  'rate',
  'ended',
  'void',
  'redeemed',
]

const PRIZE = '1 позиция: выпечка + сок'
const STARTS_AT = '2026-12-28T06:00:00.000Z'
const ENDS_AT = '2026-12-28T10:30:00.000Z'
type Result = Pick<ScanResultProps, 'screen' | 'row'> & Partial<ScanResultProps>
const closed = (reason: 'ended' | 'not_started' | 'stopped') =>
  ({ screen: 'closed', row: redeemRow({ result: 'campaign_closed', reason }) }) as Result
const noAccess = (reason: 'no_grant' | 'wrong_campaign' | 'self_redeem') =>
  ({ screen: 'noAccess', row: redeemRow({ result: 'not_authorized', reason }) }) as Result

export const RESULTS: Record<string, Result> = {
  valid: { screen: 'valid', row: redeemRow() } as Result,
  'valid, сам вернётся': { screen: 'valid', row: redeemRow(), autoReturn: true } as Result,
  'valid, тест': { screen: 'valid', row: redeemRow({ is_test: true, holder_grade: null }) } as Result,
  givenByYou: {
    screen: 'givenByYou',
    row: redeemRow({ result: 'already_used', seconds_since_redeemed: 20 }),
  } as Result,
  used: { screen: 'used', row: redeemRow({ result: 'already_used', redeemed_by_me: false }) } as Result,
  unknown: { screen: 'unknown', row: null } as Result,
  registrationQr: { screen: 'registrationQr', row: null } as Result,
  void: { screen: 'void', row: redeemRow({ result: 'invalid', reason: 'void' }) } as Result,
  'closed, ended': closed('ended'),
  'closed, not_started': closed('not_started'),
  'closed, stopped': closed('stopped'),
  'noAccess, no_grant': noAccess('no_grant'),
  'noAccess, wrong_campaign': noAccess('wrong_campaign'),
  'noAccess, self_redeem': noAccess('self_redeem'),
  slowDown: { screen: 'slowDown', row: null } as Result,
}

export function SampleResult({ result, onDone = () => {} }: { result: Result; onDone?: () => void }) {
  return (
    <ScanResult
      {...({
        prize: PRIZE,
        startsAt: STARTS_AT,
        endsAt: ENDS_AT,
        now: STARTS_AT,
        homeHref: '#',
        ...result,
      } as ScanResultProps)}
      onDone={onDone}
    />
  )
}

type Scanner = Partial<Pick<QrScanner, 'status' | 'waiting' | 'torch'>> & {
  online?: boolean
  busy?: boolean
  os?: InAppStatus['os']
  fromHomeScreen?: boolean
  chip?: { ms: number | null; failed?: boolean }
  title?: string
}
export const SCANNERS: Record<string, Scanner> = {
  explainer: { status: 'idle' },
  'explainer, iPhone': { status: 'idle', os: 'ios' },
  'explainer, с экрана «Домой»': { status: 'idle', os: 'ios', fromHomeScreen: true },
  denied: { status: 'denied' },
  'denied, Android': { status: 'denied', os: 'android' },
  busy: { status: 'busy' },
  noCamera: { status: 'noCamera' },
  insecure: { status: 'insecure' },
  failed: { status: 'failed' },
  starting: { status: 'starting' },
  scanning: { status: 'scanning', chip: { ms: 180 } },
  'scanning, фонарик': { status: 'scanning', torch: true, chip: { ms: 940 } },
  'код принят': { status: 'scanning', busy: true, torch: false, chip: { ms: 2310 } },
  checking: { status: 'scanning', busy: true, waiting: 'checking', chip: { ms: 180 } },
  slow: { status: 'scanning', busy: true, waiting: 'slow', chip: { ms: 180, failed: true } },
  offline: { status: 'paused', online: false },
  'длинное название': {
    status: 'scanning',
    torch: false,
    chip: { ms: 1260 },
    title: 'Қазақстан Республикасының Тәуелсіздік күні · №178 мамандандырылған лицей',
  },
}

export function SampleScanner({
  scanner: {
    status = 'scanning',
    waiting = null,
    torch = null,
    online = true,
    busy = false,
    chip,
    title = 'Буфет · BINOM',
    ...phone
  },
  result,
}: {
  scanner: Scanner
  result?: ReactNode
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  return (
    <CouponScannerLayout
      title={title}
      labels={useCouponLabels()}
      scanner={{ videoRef, status, waiting, torch, start: () => {}, toggleTorch: () => {} }}
      online={online}
      busy={busy}
      {...phone}
      closeHref="#"
      onManual={() => {}}
      headerActions={chip && <ConnectionChip {...chip} />}
      counters="Выдано: 132 · ты: 41"
      footer={
        <>
          <IconButton glyph="users" label="Моя смена" variant="soft" />
          <IconButton glyph="settings" label="Настройки" variant="soft" />
        </>
      }
      result={result}
    />
  )
}

export const CURVES: Record<string, ReturnType<typeof minutes>> = {
  'весь показ': minutes([
    0, 0, 0, 1, 0, 4, 19, 31, 28, 22, 17, 12, 9, 6, 7, 4, 3, 5, 2, 2, 0, 1, 3, 0, 1, 0, 0, 2, 1, 0, 1,
  ]),
  'два купона': minutes([1, 0, 0, 0, 0, 1]),
  пусто: [],
}
