// What the launch hands to its screens (prompt P6 §5.5, §6). Types only, so client components may import them.
import type { FormError } from '@/features/admin/types'
import type { Database } from '@/lib/supabase/types'
import type { ScanReason, ScanResult } from './scan-contract'
import type { campaignForm } from './schemas'
import type { CampaignState, CampaignWindow, CouponView } from './state'

type Enums = Database['public']['Enums']
export type CampaignMode = Enums['campaign_mode']
export type CampaignStatus = Enums['campaign_status']
export type CouponStatus = Enums['coupon_status']
export type CampaignRole = Extract<Enums['app_role'], 'student' | 'teacher'>

/** A text of a campaign or the name of a school; `textIn` (./texts) picks a language, Russian stands in for the others */
export type Texts = { ru: string; kk: string | null; en: string | null }

// /go/[slug] -------------------------------------------------------------------------------------------------

/** What everybody may read of a campaign. The row itself goes into `deriveCampaignState`. Drafts look like no campaign. */
export type GoCampaign = CampaignWindow & {
  id: string
  slug: string
  title: string
  school_id: string
  redeem_starts_at: string | null
  school: Texts
  /** «1 позиция: выпечка + сок» */
  prize: Texts
  /** «Буфет, 1 этаж»; every text is empty when nobody has filled it in */
  place: Texts
  isTest: boolean
}

/** The same with the names of the school's partners, for the landing page */
export type LandingCampaign = GoCampaign & { partners: Texts[] }

export type GoViewer =
  | { signedIn: false }
  | {
      signedIn: true
      onboarded: boolean
      /** Own names, '' until the person has typed them: they fill the form of the last step */
      firstName: string
      lastName: string
      email: string | null
      /** Of this campaign, in any status: the page goes on to `/me/coupon` */
      couponExists: boolean
    }

/** The fields of the form on `/go` as they were typed: a post before hydration loads the page anew and needs them back */
export type LaunchFormValues = { first_name: string; last_name: string; grade: string; accept_terms: boolean }
export type LaunchField = keyof LaunchFormValues

/**
 * Every state of docs/04 §4.5: what a coupon or a campaign is (`couponViewState`), and why the database refused one
 * (`refusalState`, where `closed` has already become the state that the campaign is in).
 */
export type CouponStateName = CouponView | 'not_eligible' | 'duplicate' | 'blocked' | 'confirm' | 'telegram' | 'rate'
/** What the texts of these states name; the times are ready to read (HH:MM in Almaty) */
export type CouponStateValues = {
  slug: string
  school: string
  max: number | null
  /** `registration_starts_at` for `not_started`, `redeem_ends_at` for `ended` */
  time: string | null
  /** «28.12» for `not_started` on another day than today: the time alone would be read as today's */
  date?: string
  /** The person's own address, for `confirm` alone */
  email: string | null
}
export type Refusal = { state: CouponStateName; values: CouponStateValues }

/**
 * The answer of `claimNow`; a coupon answers with a redirect. `retry`: the network or the database was busy, the page tries
 * again by itself (docs/04 §3.4).
 */
export type ClaimResult = { retry: true } | ({ retry: false } & Refusal)

/** The state of `useActionState` on `/go`: at most one of `error`, `refusal` and `retry` */
export type LaunchFormState = {
  values: LaunchFormValues
  /** The topmost wrong field, the others in `more` (`launch.profile.errRequired`, `launch.profile.errConsent`) */
  error?: FormError
  /** Takes the place of the form */
  refusal?: Refusal
  /** The form stays and says that it did not work (`launch.go.failed`) */
  retry?: true
}

// /me/coupon -------------------------------------------------------------------------------------------------

/**
 * The coupon for a phone without network: `localStorage[COUPON_CACHE_PREFIX + slug]` (docs/03 §11.4). `public/offline.html`
 * reads it too, so the names and types are fixed.
 */
export type SavedCoupon = {
  token: string
  /** As it is shown, «K7MP-42QX» */
  short_code: string
  prize_label: string
  redeem_location: string
  redeem_ends_at: string | null
  holder: { first_name: string; grade: number | null }
  status: CouponStatus
  qr_svg: string
  saved_at: string
}

/** A campaign for the person who holds its coupon or waits for one; the texts are in the language of the page */
export type CouponCampaign = {
  id: string
  slug: string
  title: string
  school: string
  prize: string
  /** '' when nobody has filled it in */
  place: string
  isTest: boolean
  window: CampaignWindow
  max: number | null
  /** HH:MM in Almaty: when issuing starts, and until when the coupon is good */
  opensAt: string | null
  redeemUntil: string | null
}

export type OwnCoupon = {
  id: string
  status: CouponStatus
  isTest: boolean
  /** «K7MP-42QX» */
  shortCode: string
  redeemedAt: string | null
  /** HH:MM in Almaty; for a coupon that is used while the page is open: `formatClock` of the polled time */
  redeemedTime: string | null
  /** The server's own `<svg>`: ink on white, quiet zone included */
  qrSvg: string
  holder: { firstName: string; grade: string | null }
  /** Ready for the phone, `saved_at` is added there. The only place besides the QR that holds the token. */
  offline: Omit<SavedCoupon, 'saved_at'>
}

type AtServerTime = {
  /** ISO, when the page was made: the card counts from it and never trusts the clock of the phone */
  serverNow: string
  state: CouponView
  values: CouponStateValues
}
/** For `CouponCard` */
export type CouponPage = AtServerTime & { campaign: CouponCampaign; coupon: OwnCoupon }
/** `issuing` and `not_started` go to `ClaimNow`, the rest to `CouponStateView`. No campaign: a wrong `?c=`. */
export type WithoutCoupon = AtServerTime & { campaign: CouponCampaign | null; coupon: null }

// /coupon/[token] --------------------------------------------------------------------------------------------

/**
 * Who opens the address inside a coupon's QR. The database tells the status and the time only to somebody who may scan for
 * the campaign, and to the holder, who has a page of their own for them.
 */
export type CouponInfo =
  | { for: 'holder'; slug: string }
  | {
      for: 'scanner'
      /** Of the campaign */
      title: string
      prize: string
      status: CouponStatus
      redeemedAt: string | null
    }
  | { for: 'stranger' }

// /scan ------------------------------------------------------------------------------------------------------

export type ScanCampaign = {
  id: string
  slug: string
  title: string
  prize: string
  isTest: boolean
  /** `redeem_starts_at` and `redeem_ends_at`, ISO */
  startsAt: string | null
  endsAt: string | null
}

// campaign_live_stats (docs/04 §12.2) --------------------------------------------------------------------------

/** What a coordinator gets */
export type CoordinatorStats = {
  issued: number
  redeemed: number
  my_redeemed: number
  /** `already_used` scans without the coordinators' own repeats */
  blocked_repeats: number
  per_coordinator: { name: string; redeemed: number }[]
  /** ISO */
  server_time: string
}

/** What the admin and the school_admin of the campaign's school get. Milliseconds may have a fraction. */
export type LiveStats = Omit<CoordinatorStats, 'per_coordinator'> & {
  per_coordinator: { name: string; redeemed: number; user_id: string; last_scan_at: string }[]
  status: CampaignStatus
  mode: CampaignMode
  state: CampaignState
  /** Also before the start, when `state` says `not_started` */
  issuance_paused: boolean
  /** How many may scan now */
  coordinators: number
  max: number | null
  /** null without a limit */
  remaining: number | null
  active: number
  new_accounts: number
  scans_5m: number
  by_result_5m: Partial<Record<ScanResult, number>>
  unknown_codes: number
  scan_ms_p50: number | null
  scan_ms_p95: number | null
  time_to_coupon_ms_p50: number | null
  redeemed_last_5m: number
  /** The first identity of the coupon's owner: `google`, `email`; `unknown` for an account without one */
  by_provider: Record<string, number>
  /** `screen`, `poster`, `link`, `inapp`; `unknown` when the phone did not say */
  by_source: Record<string, number>
  /** The last 30 minutes; a minute without a coupon has no row. `minute` is ISO, `formatClock` shows it. */
  issued_per_minute: { minute: string; n: number }[]
}

/** The numbers of the big screen, without anybody's name (docs/04 §4.1) */
export type PresenterStats = Pick<
  LiveStats,
  'state' | 'mode' | 'new_accounts' | 'issued' | 'redeemed' | 'max' | 'remaining' | 'blocked_repeats' | 'server_time'
>

// /admin/campaigns -------------------------------------------------------------------------------------------

export type CampaignListItem = {
  id: string
  slug: string
  title: string
  school: string
  status: CampaignStatus
  mode: CampaignMode
  state: CampaignState
  issued: number
  max: number | null
}

/** «Настройки» as the form holds them, by the names that `campaignForm` reads: `datetime-local` in Almaty time, '' when not set */
export type CampaignFormValues = Omit<ReturnType<typeof campaignForm>, 'slug' | 'school_id'>

export type CampaignCoordinator = {
  grantId: string
  userId: string
  /** null when the student has left the school: the row stays, so that the grant can be taken back */
  name: string | null
  grade: string | null
  /** «28 дек., 17:30» */
  until: string | null
  /** The end of the campaign has moved since: this person could not scan the last coupons */
  endsEarly: boolean
}

/** One scan as staff see it: never whose coupon it was */
export type CampaignScan = {
  id: number
  /** HH:MM in Almaty */
  time: string
  result: ScanResult
  reason: ScanReason | null
  /** The same scanner once more within a minute: the screen was green, and it does not count as a repeat */
  selfRepeat: boolean
  /** The coordinator; null when the account is gone or out of sight (an admin, for a school_admin) */
  by: string | null
  isTest: boolean
}

export type CampaignAdmin = {
  id: string
  slug: string
  title: string
  schoolId: string
  school: string
  status: CampaignStatus
  mode: CampaignMode
  state: CampaignState
  issuancePaused: boolean
  issued: number
  redeemed: number
  max: number | null
  /** «28 дек., 15:30» */
  redeemUntil: string | null
  /** The address for students */
  goUrl: string
  /** Live grants only, by name */
  coordinators: CampaignCoordinator[]
  /** null when the numbers cannot be read right now: the page asks again every 5 s */
  stats: LiveStats | null
  scans: CampaignScan[]
  /** Only for the admin, who alone may change them */
  settings: CampaignFormValues | null
  /** What «Перевести в боевой режим» and «Сбросить» delete. Only for the admin. */
  testData: { coupons: number; scans: number } | null
}

/** «Новая кампания» and «Настройки» */
export type CampaignFormOptions = {
  schools: { id: string; name: string }[]
  /** Actions that may be the coordinators' one (volunteer hours) */
  initiatives: { id: string; title: string; schoolId: string }[]
}

export type SchoolPartner = { name: string; sealUrl: string | null }

export type Presenter = {
  id: string
  slug: string
  title: string
  school: Texts
  state: CampaignState
  isTest: boolean
  /** «qadam.vercel.app/go/binom»: people type it, so without https:// */
  address: string
  qrSvg: string
  /** The same page with `?src=poster`, for `?print=1` */
  posterQrSvg: string
  /** HH:MM in Almaty; '' without a time */
  opensAt: string
  /** DD.MM on another day, else '' */
  opensOn: string
  /** «17:30», on another day «31.12, 17:30» */
  redeemUntil: string
  /** Always with the day: a poster hangs there before it */
  redeemUntilOnPaper: string
  prize: Texts
  place: Texts
  /** Of the school: their seals stand beside the logo */
  partners: SchoolPartner[]
  stats: PresenterStats | null
}

// Answers of the staff actions ---------------------------------------------------------------------------------

/** The help desk sees a first name and an initial, never an address or a token */
export type FoundCoupon = {
  id: string
  /** «Айгерим К.»; null for an account without names */
  holder: string | null
  grade: string | null
  shortCode: string
  status: CouponStatus
  isTest: boolean
  /** «28 дек., 11:02» */
  issuedAt: string
  redeemedAt: string | null
  redeemedBy: string | null
}

/** A coupon that only the scanners use. Its token stays inside the picture. */
export type ProbeCoupon = { svg: string; shortCode: string }

/** `changed: false`: the campaign was in this mode already and nothing was deleted */
export type ModeChange = { mode: CampaignMode; changed: boolean; coupons: number; scans: number }
export type TestDataReset = { coupons: number; scans: number }
