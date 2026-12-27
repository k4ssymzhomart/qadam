// What the campaign pages get from the queries, for their tests. The keys of an answer of `campaign_live_stats` are those of
// docs/04 §4.10; queries.test.ts and the database tests hold the real ones to it.
import { minutes, NOW } from '@/app/dev/ui/_sections/launch-samples'
import type {
  CampaignAdmin,
  CampaignCoordinator,
  CampaignFormValues,
  CampaignListItem,
  CampaignScan,
  LiveStats,
  Presenter,
} from '@/features/launch/types'

export { NOW }
export const CAMPAIGN = '60000000-0000-4000-a000-000000000001'
export const SCHOOL = '00000000-0000-4000-a000-000000000001'

export const listItem = (over: Partial<CampaignListItem> = {}): CampaignListItem => ({
  id: CAMPAIGN,
  slug: 'binom',
  title: 'Запуск в BINOM',
  school: 'BINOM',
  status: 'live',
  mode: 'test',
  state: 'open',
  issued: 132,
  max: 300,
  ...over,
})

export const live = (over: Partial<LiveStats> = {}): LiveStats => ({
  status: 'live',
  mode: 'test',
  state: 'open',
  issuance_paused: false,
  coordinators: 5,
  max: 300,
  issued: 132,
  remaining: 168,
  active: 42,
  redeemed: 90,
  my_redeemed: 0,
  blocked_repeats: 3,
  new_accounts: 120,
  scans_5m: 24,
  by_result_5m: { redeemed: 20, already_used: 4 },
  unknown_codes: 2,
  scan_ms_p50: 180.4,
  scan_ms_p95: 612.7,
  time_to_coupon_ms_p50: 24_600,
  redeemed_last_5m: 20,
  by_provider: { google: 110, email: 10 },
  by_source: { screen: 100, poster: 20, unknown: 12 },
  issued_per_minute: minutes([4, 9, 12]),
  per_coordinator: [{ name: 'Тимур А.', redeemed: 41, user_id: 'timur', last_scan_at: '2026-12-28T06:03:10.000Z' }],
  server_time: NOW,
  ...over,
})

export const coordinator = (userId: string, over: Partial<CampaignCoordinator> = {}): CampaignCoordinator => ({
  grantId: `grant-${userId}`,
  userId,
  name: 'Тимур А.',
  grade: '10 класс',
  until: '28 дек., 17:30',
  endsEarly: false,
  ...over,
})

export const scan = (id: number, over: Partial<CampaignScan> = {}): CampaignScan => ({
  id,
  time: '11:03',
  result: 'redeemed',
  reason: null,
  selfRepeat: false,
  by: 'Тимур А.',
  isTest: false,
  ...over,
})

export const settings = (over: Partial<CampaignFormValues> = {}): CampaignFormValues => ({
  title: 'Запуск в BINOM',
  prize_label: { ru: 'Выпечка и сок', kk: 'Тоқаш пен шырын', en: '' },
  redeem_location: { ru: 'Буфет, 1 этаж', kk: '', en: '' },
  registration_starts_at: '2026-12-28T08:00',
  registration_ends_at: '2026-12-28T15:00',
  redeem_starts_at: '2026-12-28T09:00',
  redeem_ends_at: '2026-12-28T15:30',
  max_coupons: '300',
  eligible_roles: ['student'],
  require_telegram: false,
  initiative_id: '',
  ...over,
})

export const campaign = (over: Partial<CampaignAdmin> = {}): CampaignAdmin => ({
  id: CAMPAIGN,
  slug: 'binom',
  title: 'Запуск в BINOM',
  schoolId: SCHOOL,
  school: 'BINOM',
  status: 'live',
  mode: 'test',
  state: 'open',
  issuancePaused: false,
  issued: 132,
  redeemed: 90,
  max: 300,
  redeemUntil: '28 дек., 15:30',
  goUrl: 'https://qadam.example/go/binom',
  coordinators: [],
  stats: live(),
  scans: [],
  settings: null,
  testData: null,
  ...over,
})

const QR = '<svg viewBox="0 0 37 37"><path d="M0 0h37v37H0z"/></svg>'
export const presenter = (over: Partial<Presenter> = {}): Presenter => ({
  id: CAMPAIGN,
  slug: 'binom',
  title: 'Запуск в BINOM',
  school: { ru: 'Школа BINOM', kk: 'BINOM мектебі', en: 'BINOM school' },
  state: 'open',
  isTest: false,
  address: 'qadam.example/go/binom',
  qrSvg: QR,
  posterQrSvg: QR.replace('<svg ', '<svg data-poster="" '),
  opensAt: '09:00',
  opensOn: '',
  redeemUntil: '15:30',
  redeemUntilOnPaper: '28.12, 15:30',
  prize: { ru: 'Выпечка и сок', kk: '', en: '' },
  place: { ru: 'Буфет, 1 этаж', kk: '', en: '' },
  partners: [{ name: 'BI Group', sealUrl: null }],
  stats: {
    state: 'open',
    mode: 'live',
    new_accounts: 120,
    issued: 132,
    redeemed: 90,
    max: 300,
    remaining: 168,
    blocked_repeats: 3,
    server_time: NOW,
  },
  ...over,
})
