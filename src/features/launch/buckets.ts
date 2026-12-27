// Coarse ranges for the two launch events (prompt P6 §5.5): enough for «how many were fast», nothing that points at a person.
import { LATENCY_FAIR_MS, LATENCY_GOOD_MS } from './config'

/** Seconds from the QR on the screen to the coupon; the upper edge belongs to the next range */
export function timeToCouponBucket(ms: number): '0-30' | '30-60' | '60-120' | '120+' {
  if (ms < 30_000) return '0-30'
  if (ms < 60_000) return '30-60'
  return ms < 120_000 ? '60-120' : '120+'
}

/** Milliseconds from the decoded frame to the colour, with the edges of the connection chip */
export function latencyBucket(ms: number): '0-600' | '600-1500' | '1500+' {
  if (ms < LATENCY_GOOD_MS) return '0-600'
  return ms < LATENCY_FAIR_MS ? '600-1500' : '1500+'
}
