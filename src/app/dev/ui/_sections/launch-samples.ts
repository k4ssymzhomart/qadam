// Sample data of /dev/ui · launch: nobody's coupon, a code that opens nothing.
import type { RedeemRow } from '@/features/launch/scan-contract'
import type { CouponPage, CouponStateValues, LiveStats } from '@/features/launch/types'

/** What `renderQrSvg` draws for a coupon of a made-up address */
const QR =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41" shape-rendering="crispEdges"><path fill="#FFFFFF" d="M0 0h41v41H0z"/><path stroke="#0B0B0F" d="M4 4.5h7m1 0h1m1 0h1m1 0h8m1 0h1m1 0h2m1 0h7M4 5.5h1m5 0h1m1 0h1m1 0h2m1 0h1m2 0h1m1 0h1m2 0h1m1 0h2m1 0h1m5 0h1M4 6.5h1m1 0h3m1 0h1m3 0h2m3 0h1m1 0h1m1 0h2m1 0h1m1 0h1m1 0h1m1 0h3m1 0h1M4 7.5h1m1 0h3m1 0h1m1 0h3m1 0h1m1 0h1m1 0h1m6 0h1m2 0h1m1 0h3m1 0h1M4 8.5h1m1 0h3m1 0h1m3 0h2m2 0h1m5 0h3m1 0h1m1 0h1m1 0h3m1 0h1M4 9.5h1m5 0h1m2 0h2m6 0h3m1 0h1m2 0h1m1 0h1m5 0h1M4 10.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M12 11.5h1m1 0h3m4 0h2m5 0h1M4 12.5h1m1 0h2m1 0h3m1 0h3m2 0h1m1 0h4m1 0h1m1 0h1m2 0h1m2 0h1m1 0h2M4 13.5h2m1 0h2m2 0h1m10 0h4m1 0h1m2 0h2m1 0h2m1 0h1M7 14.5h1m1 0h2m1 0h2m4 0h1m2 0h1m2 0h1m2 0h2m2 0h3m1 0h2M5 15.5h1m3 0h1m1 0h2m2 0h1m1 0h3m2 0h3m1 0h1m3 0h2m1 0h1m1 0h1M4 16.5h1m1 0h1m3 0h1m1 0h3m7 0h5m1 0h2m1 0h3M4 17.5h1m1 0h1m2 0h1m1 0h1m1 0h5m2 0h4m2 0h1m1 0h1m2 0h1m2 0h2M5 18.5h1m3 0h2m5 0h1m2 0h3m1 0h2m5 0h2M4 19.5h2m3 0h1m5 0h1m1 0h2m1 0h1m4 0h3m1 0h2m1 0h3M7 20.5h5m1 0h2m2 0h1m1 0h1m2 0h6m1 0h2m1 0h3M4 21.5h2m8 0h1m3 0h2m1 0h1m2 0h1m2 0h2m1 0h1m1 0h2m2 0h1M4 22.5h3m2 0h3m1 0h1m2 0h1m2 0h3m3 0h2m1 0h2m1 0h2m1 0h2M4 23.5h1m1 0h1m1 0h2m6 0h5m3 0h1m1 0h5m1 0h1m2 0h2M5 24.5h2m1 0h1m1 0h6m1 0h3m2 0h2m1 0h1m7 0h2m1 0h1M4 25.5h3m1 0h2m2 0h1m1 0h4m1 0h1m1 0h4m5 0h1m2 0h2m1 0h1M8 26.5h3m2 0h1m1 0h1m1 0h2m1 0h1m1 0h1m4 0h1m2 0h1m4 0h2M5 27.5h2m4 0h2m1 0h2m1 0h2m1 0h1m1 0h1m3 0h1m4 0h2m2 0h1M4 28.5h1m1 0h3m1 0h1m1 0h1m1 0h6m1 0h1m1 0h2m1 0h1m1 0h6m1 0h1M12 29.5h4m1 0h7m1 0h1m1 0h2m3 0h2M4 30.5h7m1 0h1m3 0h1m1 0h1m1 0h1m2 0h2m1 0h3m1 0h1m1 0h1M4 31.5h1m5 0h1m1 0h5m2 0h1m4 0h5m3 0h4M4 32.5h1m1 0h3m1 0h1m2 0h2m1 0h3m2 0h1m1 0h3m1 0h6m1 0h1m1 0h1M4 33.5h1m1 0h3m1 0h1m1 0h2m1 0h1m2 0h1m3 0h3m2 0h1m3 0h1m4 0h1M4 34.5h1m1 0h3m1 0h1m1 0h1m1 0h2m1 0h2m6 0h1m2 0h1m1 0h2m2 0h1M4 35.5h1m5 0h1m5 0h7m1 0h1m1 0h1m1 0h2m1 0h2m3 0h1M4 36.5h7m1 0h1m1 0h1m1 0h2m1 0h1m1 0h3m1 0h1m3 0h2m1 0h2"/></svg>'

export const NOW = '2026-12-28T06:04:31.000Z' // 11:04:31 in Almaty
export const VALUES: CouponStateValues = {
  slug: 'sample',
  school: 'BINOM',
  max: 300,
  time: '15:30',
  email: 'a•••@gmail.com',
}

type Over = { campaign?: Partial<CouponPage['campaign']>; coupon?: Partial<CouponPage['coupon']> }

export const couponPage = ({ campaign, coupon }: Over = {}): CouponPage => ({
  serverNow: NOW,
  state: 'active',
  values: { ...VALUES, time: null, email: null },
  campaign: {
    id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e3f',
    slug: 'sample',
    title: 'Запуск в BINOM',
    school: 'BINOM',
    prize: '1 позиция: выпечка + сок',
    place: 'Буфет, 1 этаж',
    isTest: false,
    window: {
      status: 'live',
      registration_starts_at: '2026-12-28T05:55:00.000Z',
      registration_ends_at: '2026-12-28T10:00:00.000Z',
      redeem_ends_at: '2026-12-28T10:30:00.000Z',
      issuance_paused: false,
      max_coupons: 300,
      issued_count: 132,
    },
    max: 300,
    opensAt: '10:55',
    redeemUntil: '15:30',
    ...campaign,
  },
  coupon: {
    id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e4a',
    status: 'active',
    isTest: false,
    shortCode: 'K7MP-42QX',
    redeemedAt: null,
    redeemedTime: null,
    qrSvg: QR,
    holder: { firstName: 'Аружан', grade: '9 класс' },
    offline: {
      token: 'Sample0Token0For0Ui0Kit',
      short_code: 'K7MP-42QX',
      prize_label: '1 позиция: выпечка + сок',
      redeem_location: 'Буфет, 1 этаж',
      redeem_ends_at: '2026-12-28T10:30:00.000Z',
      holder: { first_name: 'Аружан', grade: 9 },
      status: 'active',
      qr_svg: QR,
    },
    ...coupon,
  },
})

export const redeemRow = (over: Partial<RedeemRow> = {}): RedeemRow => ({
  result: 'redeemed',
  reason: null,
  redeemed_at: '2026-12-28T06:04:12.000Z',
  seconds_since_redeemed: 0,
  redeemed_by_me: true,
  redeemed_by_name: 'Тимур А.',
  holder_first_name: 'Аружан',
  holder_grade: 9,
  campaign_title: 'Запуск в BINOM',
  campaign_id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e3f',
  is_test: false,
  scan_ref: 1,
  ...over,
})

/** `counts` ends with the minute that is running */
export const minutes = (counts: number[]): LiveStats['issued_per_minute'] =>
  counts.flatMap((n, index) => {
    const minute = new Date(Date.parse('2026-12-28T06:04:00.000Z') - (counts.length - 1 - index) * 60_000)
    return n > 0 ? [{ minute: minute.toISOString(), n }] : []
  })
