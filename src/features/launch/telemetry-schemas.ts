// What `./telemetry` takes from a phone: numbers and words of a list. Without a text, so the browser needs none for it.
import { z } from 'zod'
import { ENTRY_SOURCES, LATENCY_MAX_MS } from './config'

/** `reportCouponTiming`: the phone's own clock, so any number may come. The database keeps the sensible ones of its `integer`. */
export const timingSchema = z.object({ couponId: z.uuid(), ms: z.int32(), src: z.enum(ENTRY_SOURCES) })

/** `trackCouponScan`: never a token, a code or a person */
export const scanEventSchema = z.object({
  result: z.enum(['redeemed', 'already_used', 'invalid', 'not_authorized', 'campaign_closed']),
  redeemedByMe: z.boolean(),
  latencyMs: z.int().min(0).max(LATENCY_MAX_MS),
})
