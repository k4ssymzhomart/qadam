// The words and the art of every notification (docs/01 §11.11, docs/02 §4.6), for the bell and for Telegram.
import type { useTranslations } from 'next-intl'
import type { ArtName } from '@/config/art'
import type { TelegramKey, TelegramTranslator } from '@/features/telegram/types'
import { safeNext } from '@/lib/auth/routes'

type Values = Record<string, string | number>
/** What `getTranslations('notifications')` and `useTranslations('notifications')` return */
export type NotificationTranslator = ReturnType<typeof useTranslations<'notifications'>>
type MessageKey = Parameters<NotificationTranslator>[0]
/** Formats in the reader's language and Almaty time. Only real dates and numbers get here. */
export type NotificationFormat = {
  dateTime: (value: string) => string
  date: (value: string) => string
  time: (value: string) => string
  hours: (value: number) => string
  /** `roleLabel` with the translator of `teams`; an empty title gives «любая роль» */
  role: (title: string) => string
  /** The same inside a sentence: `roleWord`. Without it the label stands there. */
  roleWord?: (title: string) => string
  /** `common.report.reason.<code>`; null for a code that has no words */
  reason: (code: string) => string | null
}
export type RenderedNotification = { art: ArtName; title: string; body: string | null }

/** Reads a payload without trusting it: a missing or odd value is null. */
type Payload = {
  text: (key: string) => string | null
  /** Ends a sentence of ours, so its own full stop goes */
  ending: (key: string) => string | null
  instant: (key: string) => string | null
  number: (key: string) => number | null
  list: (key: string) => unknown[]
}
type Context = { p: Payload; t: NotificationTranslator; f: NotificationFormat }
type Entry = {
  art: ArtName
  title: MessageKey
  body: MessageKey | ((p: Payload) => MessageKey)
  /** The values of the body, or null when one is missing: then the title stands alone. */
  values: (context: Context) => Values | null
  /** Without the values its title would say nothing either: the general one stands there. */
  whole?: true
}

function readPayload(raw: unknown): Payload {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const text = (key: string) => {
    const value = data[key]
    return typeof value === 'string' ? value.trim() || null : null
  }
  return {
    text,
    ending: (key) => text(key)?.replace(/[\s.]+$/, '') || null,
    instant: (key) => {
      const value = text(key)
      return value && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null
    },
    number: (key) => {
      const value = data[key]
      return typeof value === 'number' && Number.isFinite(value) ? value : null
    },
    list: (key) => (Array.isArray(data[key]) ? data[key] : []),
  }
}

const none = () => ({})
const titleOnly = ({ p }: Context) => {
  const title = p.text('title')
  return title ? { title } : null
}
const titleAndStart = ({ p, f }: Context) => {
  const title = p.text('title')
  const start = p.instant('starts_at')
  return title && start ? { title, date: f.dateTime(start) } : null
}
const titleAndReason = ({ p }: Context) => {
  const title = p.text('title')
  const reason = p.ending('reason')
  return title && reason ? { title, reason } : null
}
const nameOnly = ({ p }: Context) => {
  const name = p.text('name')
  return name ? { name } : null
}
/** A summary for staff: «Ученики ждут подтверждения школы: 4.» */
const countOnly = ({ p }: Context) => {
  const count = p.number('count')
  return count && count > 0 ? { count } : null
}

/** «новое время — сб, 19 дек., 10:00; новое место — Парк», from `payload.changed` (Δ3 trigger). */
function whatChanged({ p, t, f }: Context): string {
  const changed = p.list('changed')
  const start = changed.includes('starts_at') ? p.instant('starts_at') : null
  // A new start moves the end too, so the end is news only when the start stayed.
  const end = !changed.includes('starts_at') && changed.includes('ends_at') ? p.instant('ends_at') : null
  const place = changed.includes('location') ? p.text('location') : null
  const parts = [
    start && t('initiative_changed.start', { date: f.dateTime(start) }),
    end && t('initiative_changed.end', { time: f.time(end) }),
    place && t('initiative_changed.place', { place }),
    changed.includes('online_url') && t('initiative_changed.link'),
  ].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join('; ') : t('initiative_changed.details')
}

// Keys stay literal, so that `pnpm i18n:check` sees them.
const KINDS = {
  'signup.registered': {
    art: 'party',
    title: 'signup_registered.title',
    body: 'signup_registered.body',
    values: titleAndStart,
  },
  'signup.waitlisted': {
    art: 'hourglass',
    title: 'signup_waitlisted.title',
    body: 'signup_waitlisted.body',
    values: ({ p }) => {
      const title = p.text('title')
      const n = p.number('position')
      return title && n && n > 0 ? { title, n } : null
    },
  },
  'signup.promoted': {
    art: 'hourglass',
    title: 'signup_promoted.title',
    body: 'signup_promoted.body',
    values: titleOnly,
  },
  'initiative.new': {
    art: 'megaphone',
    title: 'initiative_new.title',
    body: 'initiative_new.body',
    values: titleAndStart,
  },
  'initiative.changed': {
    art: 'plan',
    title: 'initiative_changed.title',
    body: 'initiative_changed.body',
    values: (context) => {
      const title = context.p.text('title')
      return title ? { title, change: whatChanged(context) } : null
    },
  },
  'initiative.cancelled': {
    art: 'plan',
    title: 'initiative_cancelled.title',
    body: 'initiative_cancelled.body',
    values: titleAndReason,
  },
  'initiative.approved': {
    art: 'clipboard',
    title: 'initiative_approved.title',
    body: 'initiative_approved.body',
    values: ({ p }) => {
      const title = p.text('title')
      const name = p.text('name')
      return title && name ? { title, name } : null
    },
  },
  'initiative.returned': {
    art: 'highlighter',
    title: 'initiative_returned.title',
    body: 'initiative_returned.body',
    values: titleAndReason,
  },
  'initiative.proposed': {
    art: 'megaphone',
    title: 'initiative_proposed.title',
    body: 'initiative_proposed.body',
    values: titleOnly,
  },
  'hours.dispute': {
    art: 'stopwatch',
    title: 'hours_dispute.title',
    body: 'hours_dispute.body',
    values: titleOnly,
  },
  'certificate.issued': {
    art: 'rosette',
    title: 'certificate_issued.title',
    body: 'certificate_issued.body',
    values: ({ p, f }) => {
      const title = p.text('title')
      if (!title) return null
      const hours = p.number('hours')
      const booked = p.text('kind') === 'volunteer_hours' && hours !== null && hours > 0
      return booked ? { title, kind: 'volunteer_hours', hours: f.hours(hours) } : { title, kind: 'other', hours: '' }
    },
  },
  'coupon.issued': { art: 'gift', title: 'coupon_issued.title', body: 'coupon_issued.body', values: none },
  'coordinator.granted': {
    art: 'pegboard',
    title: 'coordinator_granted.title',
    body: 'coordinator_granted.body',
    values: ({ p, f }) => {
      const title = p.text('title')
      const until = p.instant('expires_at')
      return title && until ? { title, time: `${f.date(until)}, ${f.time(until)}` } : null
    },
  },
  'membership.verified': {
    art: 'gradcap',
    title: 'membership_verified.title',
    body: 'membership_verified.body',
    // The database writes an empty payload: the page adds the school's name in the reader's language.
    values: ({ p }) => {
      const school = p.text('school')
      return school ? { school } : null
    },
  },
  'consent.recorded': { art: 'scales', title: 'consent_recorded.title', body: 'consent_recorded.body', values: none },
  'teacher.verification_requested': {
    art: 'nametag',
    title: 'teacher_verification_requested.title',
    body: 'teacher_verification_requested.body',
    values: nameOnly,
  },
  'teacher.verified': {
    art: 'medal-check',
    title: 'teacher_verified.title',
    body: 'teacher_verified.body',
    values: none,
  },
  'teacher.status_changed': {
    art: 'lock',
    title: 'teacher_status_changed.title',
    body: 'teacher_status_changed.body',
    values: ({ p }) => {
      const status = p.text('status')
      const reason = p.text('reason')
      return status && reason ? { status, reason } : { status: 'other', reason: '' }
    },
  },
  'role.changed': {
    art: 'clipboard',
    title: 'role_changed.title',
    body: 'role_changed.body',
    values: ({ p }) => {
      const role = p.text('role')
      return role === 'school_admin' || role === 'teacher' ? { role } : null
    },
  },
  'work.submitted': {
    art: 'document',
    title: 'work_submitted.title',
    body: 'work_submitted.body',
    values: titleOnly,
  },
  'team.application_new': {
    art: 'blocks',
    title: 'team_application_new.title',
    body: 'team_application_new.body',
    values: ({ p, f }) => {
      const team = p.text('team')
      return team ? { team, role: f.role(p.ending('role') ?? '') } : null
    },
  },
  'team.application_decided': {
    art: 'blocks',
    title: 'team_application_decided.title',
    body: 'team_application_decided.body',
    values: ({ p }) => {
      const team = p.text('team')
      const decision = p.text('status')
      // The copy reads every other word as a refusal.
      return team && (decision === 'accepted' || decision === 'declined') ? { team, decision } : null
    },
  },
  'hackathon.registered': {
    art: 'trophy',
    title: 'hackathon_registered.title',
    body: 'hackathon_registered.body',
    values: ({ p }) => {
      const title = p.text('title')
      const team = p.text('team')
      return title && team ? { title, team } : null
    },
  },
  'hackathon.registration_open': {
    art: 'trophy',
    title: 'hackathon_registration_open.title',
    body: 'hackathon_registration_open.body',
    values: titleOnly,
  },
  // The payload holds the mark too. It is read in the work (R6), not from a list that others may see.
  'work.reviewed': {
    art: 'clipboard',
    title: 'work_reviewed.title',
    body: 'work_reviewed.body',
    values: titleOnly,
  },
  'work.needs_revision': {
    art: 'highlighter',
    title: 'work_needs_revision.title',
    body: 'work_needs_revision.body',
    values: titleOnly,
  },
  'work.hidden': { art: 'shield', title: 'work_hidden.title', body: 'work_hidden.body', values: titleAndReason },
  'report.new': {
    art: 'shield',
    title: 'report_new.title',
    body: 'report_new.body',
    values: ({ p, f }) => {
      const code = p.text('reason')
      const reason = code && f.reason(code)
      return reason ? { reason } : null
    },
  },
  'report.resolved': { art: 'shield', title: 'report_resolved.title', body: 'report_resolved.body', values: none },
} as const satisfies Record<string, Entry>

/** Phase 7: what the jobs, the bot and the correction of certificates write */
const LATER_KINDS = {
  'initiative.reminder': {
    art: 'alarm',
    title: 'initiative_reminder.title',
    body: 'initiative_reminder.body',
    values: ({ p, t, f }) => {
      const title = p.text('title')
      const start = p.instant('starts_at')
      if (!title || !start) return null
      const place = p.text('location') ?? t('initiative_reminder.online')
      return { title, date: f.date(start), time: f.time(start), place, window: p.text('window') ?? '2h' }
    },
  },
  'team.recruiting': {
    art: 'blocks',
    title: 'team_recruiting.title',
    body: 'team_recruiting.body',
    values: ({ p, f }) => {
      const team = p.text('team')
      const role = p.ending('role')
      return team && role ? { team, role: (f.roleWord ?? f.role)(role) } : null
    },
    whole: true,
  },
  'certificate.revoked': {
    art: 'rosette',
    title: 'certificate_revoked.title',
    // A corrected certificate is not a lost one.
    body: (p) => (p.text('replaced_by') ? 'certificate_revoked.replaced' : 'certificate_revoked.body'),
    values: titleOnly,
  },
  'telegram.linked': { art: 'phone', title: 'telegram_linked.title', body: 'telegram_linked.body', values: none },
  'review.overdue': {
    art: 'document',
    title: 'review_overdue.title',
    body: 'review_overdue.body',
    values: (context) => {
      const waiting = countOnly(context)
      const days = context.p.number('days')
      return waiting && days && days > 0 ? { ...waiting, days } : null
    },
  },
  'confirm.pending': {
    art: 'clipboard',
    title: 'confirm_pending.title',
    body: 'confirm_pending.body',
    values: titleOnly,
  },
  'proposal.pending': {
    art: 'megaphone',
    title: 'proposal_pending.title',
    body: 'proposal_pending.body',
    values: countOnly,
  },
  'membership.requested': {
    art: 'gradcap',
    title: 'membership_requested.title',
    body: 'membership_requested.body',
    values: countOnly,
  },
  'consent.requested': {
    art: 'scales',
    title: 'consent_requested.title',
    body: 'consent_requested.body',
    values: countOnly,
  },
} as const satisfies Record<string, Entry>

export type NotificationKind = keyof typeof KINDS
export const KNOWN_KINDS = Object.keys(KINDS) as NotificationKind[]
const ENTRIES: Record<string, Entry> = { ...KINDS, ...LATER_KINDS }
/** Every kind that has words of its own. The two digests have none: they are not rows. */
export const ALL_KINDS: readonly string[] = Object.keys(ENTRIES)

/** The bell, or Telegram with `translatorsFor(locale).telegram` */
export type NotificationChannel =
  { channel?: 'in_app'; telegram?: undefined } | { channel: 'telegram'; telegram: TelegramTranslator }

export function renderNotification(
  kind: string,
  payload: unknown,
  t: NotificationTranslator,
  format: NotificationFormat,
  { telegram }: NotificationChannel = {},
): RenderedNotification {
  const entry = Object.hasOwn(ENTRIES, kind) ? ENTRIES[kind] : undefined
  const p = readPayload(payload)
  const values = entry?.values({ p, t, f: format }) ?? null
  if (!entry || (entry.whole && !values)) return { art: 'envelope', title: t('fallback.title'), body: null }
  const key = typeof entry.body === 'function' ? entry.body(p) : entry.body
  return { art: entry.art, title: t(entry.title), body: values && sentence(key, values, t, telegram) }
}

/**
 * Telegram has a line for each body of the bell: `telegram.signup_registered`, `telegram.certificate_revoked_replaced`. Its
 * translator throws for a text that asks for a value we do not have: then the title stands alone.
 */
function sentence(key: MessageKey, values: Values, t: NotificationTranslator, telegram?: TelegramTranslator) {
  if (!telegram) return t(key, values)
  const line = key.replace('.body', '').replace('.', '_') as TelegramKey
  try {
    return telegram.has(line) ? telegram(line, values) : t(key, values)
  } catch {
    return null
  }
}

/** The place a row opens, or null when its link would leave the app: the row then stays text. */
export function notificationHref(link: string | null): string | null {
  const href = safeNext(link)
  return href === '/' ? null : href
}
