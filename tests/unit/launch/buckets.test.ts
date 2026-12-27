import { describe, expect, it } from 'vitest'
import { EVENTS } from '@/features/analytics/events'
import { latencyBucket, timeToCouponBucket } from '@/features/launch/buckets'

const CAMPAIGN = '60000000-0000-4000-a000-000000000001'

describe('timeToCouponBucket: seconds from the QR to the coupon', () => {
  it.each([
    [0, '0-30'],
    [29_999, '0-30'],
    [30_000, '30-60'],
    [59_999, '30-60'],
    [60_000, '60-120'],
    [119_999, '60-120'],
    [120_000, '120+'],
    [40 * 60_000, '120+'], // somebody came back after the break
    [-5_000, '0-30'], // the clock of the phone was set back
  ])('%i ms → %s', (ms, bucket) => {
    expect(timeToCouponBucket(ms)).toBe(bucket)
    expect(
      EVENTS.coupon_issued.safeParse({ campaign_id: CAMPAIGN, provider: 'google', time_to_coupon_bucket: bucket })
        .success,
    ).toBe(true)
  })
})

describe('latencyBucket: milliseconds from the decoded frame to the colour', () => {
  it.each([
    [0, '0-600'],
    [599, '0-600'],
    [600, '600-1500'],
    [1_499, '600-1500'],
    [1_500, '1500+'],
    [60_000, '1500+'],
  ])('%i ms → %s', (ms, bucket) => {
    expect(latencyBucket(ms)).toBe(bucket)
    expect(
      EVENTS.coupon_scan.safeParse({ result: 'redeemed', redeemed_by_me: true, latency_ms_bucket: bucket }).success,
    ).toBe(true)
  })
})
