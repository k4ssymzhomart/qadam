'use server'
// What the phones of a launch report (prompt P6 §5.5): how fast a coupon came and how fast a scan was answered. Always the
// same answer, never a way to /login, never a name, a code or a token. Not in ./actions, so that the card and the scanner,
// which report and nothing else, do not carry the texts of the forms there (tests/unit/i18n/client-texts.test.ts).
import type { JwtPayload } from '@supabase/supabase-js'
import { headers } from 'next/headers'
import { getLocale } from 'next-intl/server'
import type { TrackContext } from '@/features/analytics/context'
import { track } from '@/features/analytics/track'
import { createClient } from '@/lib/supabase/server'
import { latencyBucket, timeToCouponBucket } from './buckets'
import { signInMethod } from './complete-profile'
import { logFailure } from './log'
import { scanEventSchema, timingSchema } from './telemetry-schemas'

type Client = Awaited<ReturnType<typeof createClient>>

const NOTED = { ok: true } as const

async function sender(supabase: Client): Promise<{ claims: JwtPayload; who: TrackContext } | null> {
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (!claims) return null
  const [profile, h, locale] = await Promise.all([
    supabase.from('profiles').select('role, school_id, grade').eq('id', claims.sub).maybeSingle(),
    headers(),
    getLocale(),
  ])
  const { role, school_id: schoolId, grade } = profile.data ?? {}
  return { claims, who: { userId: claims.sub, role, schoolId, grade, locale, userAgent: h.get('user-agent') } }
}

/** `report_time_to_coupon` keeps nothing else: a poster from yesterday says nothing about how fast it went. */
const TIME_TO_COUPON = { min: 1_000, max: 1_800_000 } as const

/** Once for a coupon: the row knows whether its time has been noted. */
export async function reportCouponTiming(input: unknown): Promise<{ ok: true }> {
  const parsed = timingSchema.safeParse(input)
  if (!parsed.success) return NOTED
  const { couponId, ms, src } = parsed.data
  if (ms < TIME_TO_COUPON.min || ms > TIME_TO_COUPON.max) return NOTED
  try {
    const supabase = await createClient()
    const from = await sender(supabase)
    if (!from) return NOTED
    const { data: coupon } = await supabase
      .from('coupons')
      .select('campaign_id, time_to_coupon_ms')
      .eq('id', couponId)
      .eq('user_id', from.claims.sub)
      .maybeSingle()
    if (!coupon || coupon.time_to_coupon_ms !== null) return NOTED
    const { error } = await supabase.rpc('report_time_to_coupon', { p_coupon_id: couponId, p_ms: ms, p_src: src })
    if (error) logFailure('timing', error)
    else
      await track(
        'coupon_issued',
        {
          campaign_id: coupon.campaign_id,
          provider: signInMethod(from.claims),
          time_to_coupon_bucket: timeToCouponBucket(ms),
        },
        from.who,
      )
  } catch {
    logFailure('timing', {})
  }
  return NOTED
}

export async function trackCouponScan(input: unknown): Promise<{ ok: true }> {
  const parsed = scanEventSchema.safeParse(input)
  if (!parsed.success) return NOTED
  const { result, redeemedByMe, latencyMs } = parsed.data
  try {
    const from = await sender(await createClient())
    const scan = { result, redeemed_by_me: redeemedByMe, latency_ms_bucket: latencyBucket(latencyMs) }
    if (from) await track('coupon_scan', scan, from.who)
  } catch {
    logFailure('scan_event', {})
  }
  return NOTED
}
