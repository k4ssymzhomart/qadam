// Pure helpers for analytics rows (unit-tested). No I/O here.
import { createHmac } from 'node:crypto'
import type { Locale } from '@/i18n/locales'
import type { Database } from '@/lib/supabase/types'
import { EVENTS, isEventName, type EventName } from './events'

export type AppRole = Database['public']['Enums']['app_role']
export type Platform = 'ios' | 'android' | 'desktop' | 'other'

/** Students only: `5-6`, `7-8`, `9-11` (docs/01 §12.1). */
export function gradeBand(grade: number | null | undefined): '5-6' | '7-8' | '9-11' | undefined {
  if (grade == null) return undefined
  if (grade >= 5 && grade <= 6) return '5-6'
  if (grade >= 7 && grade <= 8) return '7-8'
  if (grade >= 9 && grade <= 11) return '9-11'
  return undefined
}

/** Coarse platform from the user agent; iPadOS reports a Mac but says "Mobile". */
export function platformFromUserAgent(ua: string | null | undefined): Platform {
  if (!ua) return 'other'
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua))) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  if (/Windows NT|Macintosh|X11|Linux x86_64|CrOS/i.test(ua)) return 'desktop'
  return 'other'
}

/** HMAC-SHA256(user id, ANALYTICS_SECRET) as hex: stable per user, never the id itself. */
export const actorKey = (userId: string, secret: string) => createHmac('sha256', secret).update(userId).digest('hex')

/** The calendar day in Asia/Almaty as YYYY-MM-DD (en-CA formats ISO-style). */
export const almatyDay = (at: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Almaty',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)

/** ActivityPing fires once per Almaty day per browser. */
export const shouldPing = (stored: string | null, today: string) => stored !== today

export type TrackContext = {
  userId?: string | null
  role?: AppRole | null
  schoolId?: string | null
  grade?: number | null
  locale?: Locale | null
  userAgent?: string | null
  /** client events only: the installed PWA */
  standalone?: boolean
}

export type EventRow = {
  event: EventName
  actor_key: string | null
  role: AppRole | null
  school_id: string | null
  props: Record<string, unknown>
}

/** Validates an event against the whitelist and adds the common properties; null drops it. */
export function buildEventRow(event: string, props: unknown, ctx: TrackContext, secret: string): EventRow | null {
  if (!isEventName(event)) return null
  const parsed = EVENTS[event].safeParse(props ?? {})
  if (!parsed.success) return null
  const common: Record<string, unknown> = { platform: platformFromUserAgent(ctx.userAgent) }
  if (ctx.locale) common.locale = ctx.locale
  if (ctx.role === 'student') {
    const band = gradeBand(ctx.grade)
    if (band) common.grade_band = band
  }
  if (typeof ctx.standalone === 'boolean') common.standalone = ctx.standalone
  return {
    event,
    actor_key: ctx.userId ? actorKey(ctx.userId, secret) : null,
    role: ctx.role ?? null,
    school_id: ctx.schoolId ?? null,
    props: { ...(parsed.data as Record<string, unknown>), ...common },
  }
}
