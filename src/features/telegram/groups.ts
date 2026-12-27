// Which kinds of notification stand behind which switch of the settings (P7 §5.6, docs/03 §12.2): the only list for the
// settings, the check of preferences and the tests. No imports, so client components may use it.
export const STUDENT_GROUPS = {
  forYou: ['initiative.new', 'team.recruiting', 'hackathon.registration_open'],
  mySignups: [
    'signup.registered',
    'signup.waitlisted',
    'signup.promoted',
    'initiative.changed',
    'initiative.cancelled',
    'initiative.approved',
    'initiative.returned',
  ],
  reminders: ['initiative.reminder'],
  reviews: ['work.reviewed', 'work.needs_revision', 'work.hidden'],
  teams: ['team.application_new', 'team.application_decided', 'hackathon.registered'],
  certificates: ['certificate.issued', 'certificate.revoked'],
  digest: ['digest.weekly'],
} as const
export const STAFF_GROUPS = { staffDigest: ['digest.teacher'] } as const
/** No switch of their own: only «Присылать в Telegram» stops them. */
export const ALWAYS_TELEGRAM = [
  'coupon.issued',
  'coordinator.granted',
  'membership.verified',
  'consent.recorded',
  'telegram.linked',
  'teacher.verification_requested',
  'teacher.verified',
  'teacher.status_changed',
  'role.changed',
  'work.submitted',
  'review.overdue',
  'confirm.pending',
  'proposal.pending',
  'initiative.proposed',
  'membership.requested',
  'consent.requested',
  'report.new',
] as const
/** Never leave the app; `claim_telegram_batch` skips them. */
export const IN_APP_ONLY = ['report.resolved', 'hours.dispute'] as const

export type StudentGroup = keyof typeof STUDENT_GROUPS
export type StaffGroup = keyof typeof STAFF_GROUPS
export type NotificationGroupName = StudentGroup | StaffGroup
/** A kind that a person may switch off; what `profile_private.notification_prefs.telegram_muted` holds */
export type MutableKind = (typeof STUDENT_GROUPS)[StudentGroup][number] | (typeof STAFF_GROUPS)[StaffGroup][number]

const GROUPS: Record<NotificationGroupName, readonly MutableKind[]> = { ...STUDENT_GROUPS, ...STAFF_GROUPS }
/** In the order of the settings page */
export const STUDENT_GROUP_NAMES = Object.keys(STUDENT_GROUPS) as StudentGroup[]
export const STAFF_GROUP_NAMES = Object.keys(STAFF_GROUPS) as StaffGroup[]
export const MUTABLE_KINDS: readonly MutableKind[] = Object.values(GROUPS).flat()
export const isMutableKind = (kind: unknown): kind is MutableKind => MUTABLE_KINDS.some((one) => one === kind)

/** Is the switch of this group on? It is while one of its kinds still arrives. */
export const isGroupOn = (group: NotificationGroupName, muted: readonly string[]): boolean =>
  GROUPS[group].some((kind) => !muted.includes(kind))

/** The new `muted` after a tap on the switch of a group: all its kinds go in or out together. */
export function withGroup(group: NotificationGroupName, on: boolean, muted: readonly string[]): MutableKind[] {
  const kinds = GROUPS[group]
  const rest = muted.filter(isMutableKind).filter((kind) => !kinds.includes(kind))
  return on ? rest : [...rest, ...kinds]
}
