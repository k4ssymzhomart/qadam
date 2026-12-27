import type { ComponentPropsWithoutRef } from 'react'
import type { Database } from '@/lib/supabase/types'
import { cn } from '@/lib/cn'
import { Glyph, type GlyphName } from './glyph'

type DbEnum = Database['public']['Enums']

/** The canonical enum values each kind accepts (docs/02 §8.6, names from docs/03). */
type StatusValues = {
  work_status: DbEnum['work_status']
  signup_status: DbEnum['signup_status']
  application_status: DbEnum['application_status']
  initiative_status: DbEnum['initiative_status']
  hackathon_status: DbEnum['hackathon_status']
  coupon_status: DbEnum['coupon_status']
  certificate_status: DbEnum['certificate_status']
  /** `none` (no teacher role asked for) never shows a pill */
  teacher_status: Exclude<DbEnum['teacher_status'], 'none'>
  campaign_status: DbEnum['campaign_status']
  /** docs/03 Δ6 creates this enum in P6 */
  campaign_mode: 'test' | 'live'
  /** A row of «Последние сканы» (docs/02 §7.26); the answer itself fills the screen, `ScanResult` */
  scan_result: DbEnum['scan_result']
}
export type StatusKind = keyof StatusValues
export type StatusValue<K extends StatusKind> = StatusValues[K]

/** docs/02 §2.3: a soft background with its own *-ink text; neutral = mist + muted. */
export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'
export type StatusLook = { tone: StatusTone; glyph: GlyphName | null }

// docs/02 §8.6, one row per enum value. Typed against the generated enums, so a new value fails `tsc` here.
const STATUS: { [K in StatusKind]: Record<StatusValues[K], StatusLook> } = {
  work_status: {
    draft: { tone: 'neutral', glyph: null },
    submitted: { tone: 'info', glyph: 'hourglass' },
    needs_revision: { tone: 'warning', glyph: 'pencil' },
    reviewed: { tone: 'success', glyph: 'check' },
  },
  signup_status: {
    registered: { tone: 'info', glyph: 'check' },
    waitlisted: { tone: 'warning', glyph: 'clock' },
    cancelled: { tone: 'neutral', glyph: null },
    attended: { tone: 'warning', glyph: 'hourglass' }, // not yet confirmed by the curator
    no_show: { tone: 'neutral', glyph: null },
  },
  application_status: {
    pending: { tone: 'info', glyph: 'send' },
    accepted: { tone: 'success', glyph: 'check' },
    declined: { tone: 'neutral', glyph: null },
    withdrawn: { tone: 'neutral', glyph: null },
  },
  initiative_status: {
    draft: { tone: 'neutral', glyph: null },
    pending_approval: { tone: 'warning', glyph: 'clock' },
    published: { tone: 'info', glyph: null },
    cancelled: { tone: 'danger', glyph: 'x-circle' },
    completed: { tone: 'neutral', glyph: 'check' },
  },
  hackathon_status: {
    announced: { tone: 'neutral', glyph: null },
    registration_open: { tone: 'success', glyph: null },
    in_progress: { tone: 'info', glyph: 'clock' },
    judging: { tone: 'warning', glyph: 'hourglass' },
    finished: { tone: 'neutral', glyph: 'check' },
  },
  coupon_status: {
    active: { tone: 'success', glyph: null },
    redeemed: { tone: 'neutral', glyph: 'check' },
    void: { tone: 'danger', glyph: 'x-circle' },
  },
  certificate_status: {
    issued: { tone: 'success', glyph: 'check' },
    revoked: { tone: 'danger', glyph: 'x-circle' },
  },
  teacher_status: {
    pending: { tone: 'warning', glyph: 'hourglass' },
    verified: { tone: 'success', glyph: 'check' },
    rejected: { tone: 'danger', glyph: 'x-circle' },
    revoked: { tone: 'danger', glyph: 'x-circle' },
  },
  campaign_status: {
    draft: { tone: 'neutral', glyph: null },
    live: { tone: 'success', glyph: null },
    closed: { tone: 'neutral', glyph: null },
  },
  campaign_mode: {
    test: { tone: 'warning', glyph: null },
    live: { tone: 'success', glyph: null },
  },
  // as on the full screen (docs/02 §5.7.10)
  scan_result: {
    redeemed: { tone: 'success', glyph: 'check' },
    already_used: { tone: 'danger', glyph: 'x-circle' },
    invalid: { tone: 'danger', glyph: 'qr-off' },
    not_authorized: { tone: 'warning', glyph: 'lock' },
    campaign_closed: { tone: 'warning', glyph: 'clock' },
  },
}

/** `signup_status` · `attended` once the curator confirmed it: «Участие подтверждено». */
const ATTENDED_CONFIRMED: StatusLook = { tone: 'success', glyph: 'check' }

/** Tone and glyph of a canonical enum value (docs/02 §8.6). `confirmed` only matters for an attended signup. */
export function statusTone<K extends StatusKind>(kind: K, status: StatusValue<K>, confirmed = false): StatusLook {
  if (kind === 'signup_status' && status === 'attended' && confirmed) return ATTENDED_CONFIRMED
  return STATUS[kind][status]
}

const SIZE = {
  sm: 'min-h-6.5 gap-1 px-2.5 text-small-strong',
  md: 'min-h-8 gap-1.5 px-3 text-label font-semibold',
} as const
const TONE: Record<StatusTone, string> = {
  neutral: 'bg-mist text-muted',
  info: 'bg-info-soft text-info-ink',
  success: 'bg-success-soft text-success-ink',
  warning: 'bg-warning-soft text-warning-ink',
  danger: 'bg-danger-soft text-danger-ink',
}
// On violet the pill turns white and keeps the tone's ink text (all ≥ 5.69:1 on white, docs/02 §2.4).
const ON_VIOLET: Record<StatusTone, string> = {
  neutral: 'bg-white text-muted',
  info: 'bg-white text-info-ink',
  success: 'bg-white text-success-ink',
  warning: 'bg-white text-warning-ink',
  danger: 'bg-white text-danger-ink',
}

type StatusTarget = {
  [K in StatusKind]: {
    kind: K
    status: StatusValue<K>
    /** signup_status · attended only: the curator confirmed the participation */
    confirmed?: K extends 'signup_status' ? boolean : never
  }
}[StatusKind]
type Own = {
  /** Required: each phase passes its own status copy; the pill fixes tone and glyph only (P1 §0.5 item 6). */
  label: string
  size?: 'sm' | 'md'
  /** White pill with the tone's ink text, for violet surfaces */
  onViolet?: boolean
  className?: string
}
export type StatusPillProps = StatusTarget & Own & Omit<ComponentPropsWithoutRef<'span'>, keyof Own | 'children'>

/** A status as a soft pill with a 14 glyph and a word (docs/02 §5.6.11); colour is never the only cue. */
export function StatusPill({
  kind,
  status,
  confirmed,
  label,
  size = 'sm',
  onViolet,
  className,
  ...rest
}: StatusPillProps) {
  const { tone, glyph } = statusTone(kind, status, confirmed)
  return (
    <span
      data-tone={tone}
      data-glyph={glyph ?? undefined}
      className={cn(
        'inline-flex max-w-full items-center rounded-full py-1',
        SIZE[size],
        onViolet ? ON_VIOLET[tone] : TONE[tone],
        className,
      )}
      {...rest}
    >
      {glyph && <Glyph name={glyph} width={14} height={14} className="shrink-0" />}
      <span className="min-w-0">{label}</span>
    </span>
  )
}
