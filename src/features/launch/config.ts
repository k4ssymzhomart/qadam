// Every interval and threshold of the launch in one place (docs/04; the section stands in brackets). When a load test is too
// slow, the polls are raised here and nowhere else (§8.6). No imports: `/go` loads this file as well.

// Live numbers come from polls, never from Realtime (LR-12)
export const PRESENTER_POLL_MS = 2_000
export const ADMIN_POLL_MS = 5_000
export const COORDINATOR_POLL_MS = 10_000

// The student's card asks often for some minutes after it was opened or came back to the front, then seldom (§5.10)
export const CARD_POLL_MS = 4_000
export const CARD_POLL_OFTEN_FOR_MS = 180_000
export const CARD_POLL_SELDOM_MS = 15_000
export const CARD_FLIP_MS = 300

// Scanner (§5.9)
export const DECODE_EVERY_MS = 120
/** The same code is ignored for this long after it was handled: it is often still in the picture */
export const DEDUPE_MS = 4_000
export const CHECKING_AFTER_MS = 300
export const SLOW_AFTER_MS = 4_000
export const REDEEM_ATTEMPTS = 3
export const REDEEM_TIMEOUT_MS = 8_000
/** «Начнётся в …» is worth a moment, not a wait */
export const TIMES_TIMEOUT_MS = 2_000
/** Before the second, third, … attempt; three attempts use the first two */
export const RETRY_BACKOFF_MS: readonly number[] = [500, 1_000, 2_000]

// Result screens (§4.8)
export const AUTO_RETURN_MS = 2_500
/** `screenFor`: my own repeat is green for less than this many seconds, the database counts them */
export const GIVEN_BY_YOU_S = 60
export const VIBRATE_OK = 60
export const VIBRATE_NOT_OK: readonly number[] = [80, 60, 80]
/** The connection chip (§4.7) and the target from decode to colour (§1.4): green below the first, amber below the second */
export const LATENCY_GOOD_MS = 600
export const LATENCY_FAIR_MS = 1_500
/** `report_scan_latency` ignores what is longer */
export const LATENCY_MAX_MS = 60_000

// Presenter screen (§4.1)
export const STALE_AFTER_MS = 10_000
export const COUNTER_ROLL_MS = 400
export const TOAST_FOR_MS = 2_000
export const TOASTS_AT_MOST = 3

// `/go` (§3.4, §3.6, §3.8)
/** The address of a campaign; the database asks for the same (docs/04 §7.2) */
export const CAMPAIGN_SLUG = /^[a-z0-9-]{2,40}$/
export const LAUNCH_COOKIE_MAX_AGE_S = 900
/** Back from Google without a session or an error within this time: the browser did not let Google finish */
export const GOOGLE_RECOVERY_MS = 180_000
export const SLOW_NETWORK_AFTER_MS = 10_000
export const CLAIM_RETRIES = 3
/** A phone that waits for the start asks whether it was moved */
export const START_POLL_MS = 15_000
/** A random wait between these two, so that a full hall does not come back in the same second */
export const CLAIM_RETRY_FROM_MS = 1_500
export const CLAIM_RETRY_TO_MS = 3_000
/** `report_time_to_coupon` ignores what is longer: a visit from before that is another one */
export const TIME_TO_COUPON_MAX_MS = 1_800_000
export const ENTRY_SOURCES = ['screen', 'poster', 'link', 'inapp'] as const
export type EntrySource = (typeof ENTRY_SOURCES)[number]
/**
 * `?src=` of the address, as `searchParams` of a page or of a URL gives it. The QR on the big screen carries none, and a word
 * we do not know counts as none. Of two the last one counts: `chromeIntentUrl` puts `inapp` behind the `poster` of a poster.
 */
export function entrySource(src: string | string[] | null | undefined): EntrySource {
  const last = Array.isArray(src) ? src[src.length - 1] : src
  return ENTRY_SOURCES.find((known) => known === last) ?? 'screen'
}

// Campaign page (§4.10): five lanes and a reserve
export const COORDINATORS_WANTED = 6

// What stays on the device. `qadam:` goes with the person who signs out, `qadam-pref:` belongs to the phone.
/** localStorage: sound and return to the camera */
export const SCAN_PREF_KEY = 'qadam-pref:scan'
/** localStorage, + slug: the coupon for a phone without network */
export const COUPON_CACHE_PREFIX = 'qadam:coupon:v1:'
/** localStorage, + slug: when and from where the visitor came to `/go/<slug>` */
export const GO_KEY_PREFIX = 'qadam:go:'
/** sessionStorage: when the form went to Google */
export const GOOGLE_STARTED_KEY = 'qadam:google_started_at'
