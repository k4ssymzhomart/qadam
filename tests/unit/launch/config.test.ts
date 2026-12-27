import { describe, expect, it } from 'vitest'
import { chromeIntentUrl } from '@/features/launch/inapp'
import { couponKey, OFFLINE_PREFIX } from '@/components/pwa/offline-storage'
import * as config from '@/features/launch/config'
import { screenFor, type RedeemRow } from '@/features/launch/scan-contract'

// The numbers of prompt P6 §5.9 and docs/04, so that nobody changes one by accident
it('keeps the intervals of the runbook', () => {
  expect(config).toMatchObject({
    PRESENTER_POLL_MS: 2_000,
    ADMIN_POLL_MS: 5_000,
    COORDINATOR_POLL_MS: 10_000,
    CARD_POLL_MS: 4_000,
    CARD_POLL_OFTEN_FOR_MS: 180_000,
    CARD_POLL_SELDOM_MS: 15_000,
    DEDUPE_MS: 4_000,
    REDEEM_ATTEMPTS: 3,
    REDEEM_TIMEOUT_MS: 8_000,
    RETRY_BACKOFF_MS: [500, 1_000, 2_000],
    CHECKING_AFTER_MS: 300,
    SLOW_AFTER_MS: 4_000,
    AUTO_RETURN_MS: 2_500,
    LAUNCH_COOKIE_MAX_AGE_S: 900,
    GOOGLE_RECOVERY_MS: 180_000,
  })
})

it('counts «given by you» as screenFor does', () => {
  const at = (seconds: number) =>
    screenFor({ result: 'already_used', redeemed_by_me: true, seconds_since_redeemed: seconds } as RedeemRow)
  expect(at(config.GIVEN_BY_YOU_S - 1)).toBe('givenByYou')
  expect(at(config.GIVEN_BY_YOU_S)).toBe('used')
})

it('lets a lost answer be asked again while it still counts as mine', () => {
  const waits = config.RETRY_BACKOFF_MS.slice(0, config.REDEEM_ATTEMPTS - 1).reduce((sum, ms) => sum + ms, 0)
  // Each attempt may also wait as long again for a new token
  const longest = 2 * config.REDEEM_ATTEMPTS * config.REDEEM_TIMEOUT_MS + waits
  expect(longest).toBeLessThan(config.GIVEN_BY_YOU_S * 1000)
})

describe('what stays on the device', () => {
  it('goes with the person who signs out, except the settings of the scanner', () => {
    for (const key of [config.COUPON_CACHE_PREFIX, config.GO_KEY_PREFIX, config.GOOGLE_STARTED_KEY])
      expect(key.startsWith(OFFLINE_PREFIX)).toBe(true)
    expect(config.SCAN_PREF_KEY.startsWith(OFFLINE_PREFIX)).toBe(false)
  })

  it('keeps the coupon where the offline page looks for it', () => {
    expect(`${config.COUPON_CACHE_PREFIX}binom`).toBe(couponKey('binom'))
  })
})

it.each([
  ['poster', 'poster'],
  ['link', 'link'],
  ['inapp', 'inapp'],
  ['screen', 'screen'],
  [null, 'screen'],
  [undefined, 'screen'],
  ['', 'screen'],
  ['Poster', 'screen'],
  ['<script>', 'screen'],
  [['poster', 'inapp'], 'inapp'],
  [['poster', 'x'], 'screen'],
  [[], 'screen'],
])('entrySource: ?src=%s → %s', (src, source) => expect(config.entrySource(src)).toBe(source))

it('entrySource: a poster that was scanned inside an app and opened in Chrome', () => {
  const intent = chromeIntentUrl('https://qadam.example/go/binom?src=poster')
  const query = /\?([^#]*)#Intent/.exec(intent)![1]
  expect(config.entrySource(new URLSearchParams(query).getAll('src'))).toBe('inapp')
})
