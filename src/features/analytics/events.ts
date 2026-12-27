// G3 whitelist (docs/01 §12.2): every event is a zod object of exactly its listed properties. Unknown keys are
// stripped; an invalid value drops the whole event. Never names, emails, free text, tokens or codes (§12.1).
import { z } from 'zod'

const bucket = z.string().regex(/^\d+(-\d+|\+)?$/) // `*_bucket`: "0", "1-2", "10+"
const int = z.number().int()
// Of an error (P7 §5.10): the pattern of a route and Next's number of the error. An odd number is left out, the event stays.
const route = z
  .string()
  .max(120)
  .regex(/^\/[\w[\].*/-]*$/)
const digest = z
  .string()
  .max(64)
  .regex(/^[\w@-]+$/)
  .optional()
  .catch(undefined)

export const EVENTS = {
  portal_viewed: z.object({ segment: z.enum(['student', 'teacher', 'committee']) }),
  signup_completed: z.object({
    method: z.enum(['google', 'email_code', 'password']),
    source: z.enum(['organic', 'campaign', 'showcase', 'invite']),
  }),
  onboarding_completed: z.object({
    variant: z.enum(['full', 'launch']),
    skipped_steps: int.min(0).max(3),
    duration_bucket: bucket,
  }),
  school_verified: z.object({ method: z.enum(['join_code', 'campaign', 'email_domain', 'staff']) }),
  teacher_verified: z.object({ decision: z.enum(['approved', 'rejected']), wait_hours_bucket: bucket }),
  app_opened: z.object({}),
  initiative_published: z.object({
    format: z.enum(['offline', 'online', 'hybrid']),
    origin: z.enum(['teacher', 'student_proposal']),
    capacity_bucket: bucket,
    visibility: z.enum(['private', 'school', 'public']),
  }),
  initiative_joined: z.object({
    result: z.enum(['registered', 'waitlisted']),
    entry: z.enum(['feed', 'detail', 'home', 'telegram']),
  }),
  signup_cancelled: z.object({ by: z.enum(['student', 'organiser']), hours_before_start_bucket: bucket }),
  attendance_marked: z.object({
    method: z.enum(['manual', 'qr', 'walk_in']),
    actor: z.enum(['teacher', 'coordinator']),
  }),
  participants_confirmed: z.object({ attended_bucket: bucket, hours_total_bucket: bucket, lag_hours_bucket: bucket }),
  work_submitted: z.object({
    type: z.enum(['project', 'research']),
    round: int.min(1),
    files_bucket: bucket,
    visibility: z.enum(['private', 'school', 'public']),
    author_display: z.enum(['name', 'pseudonym', 'anonymous']),
  }),
  work_reviewed: z.object({
    outcome: z.enum(['reviewed', 'needs_revision']),
    round: int.min(1),
    turnaround_hours_bucket: bucket,
  }),
  team_call_opened: z.object({ context: z.enum(['work', 'hackathon']), roles_count: int.min(0) }),
  team_application: z.object({ action: z.enum(['sent', 'accepted', 'declined', 'withdrawn']) }),
  hackathon_action: z.object({ action: z.enum(['team_registered', 'final_submitted']), team_size: int.min(1) }),
  report_created: z.object({
    reason: z.enum(['inappropriate', 'personal_data', 'bullying', 'plagiarism', 'spam', 'other']),
  }),
  certificate_issued: z.object({
    kind: z.enum(['participation', 'volunteer_hours', 'project_defense', 'hackathon', 'award']),
  }),
  certificate_verified: z.object({
    result: z.enum(['valid', 'revoked', 'not_found']),
    source: z.enum(['committee', 'school', 'public_external']),
  }),
  search_performed: z.object({
    surface: z.enum(['global', 'committee', 'explore']),
    filters_count: int.min(0),
    results_bucket: bucket,
    clicked: z.boolean(),
  }),
  portfolio_viewed: z.object({ viewer: z.enum(['committee', 'self_preview']) }),
  export_created: z.object({
    format: z.enum(['pdf', 'csv', 'xlsx', 'json']),
    scope: z.enum(['portfolio', 'shortlist', 'participants', 'my_data']),
  }),
  coupon_issued: z.object({
    campaign_id: z.uuid(),
    provider: z.enum(['google', 'email_code', 'password']),
    time_to_coupon_bucket: bucket,
  }),
  coupon_scan: z.object({
    result: z.enum(['redeemed', 'already_used', 'invalid', 'not_authorized', 'campaign_closed']),
    redeemed_by_me: z.boolean(),
    latency_ms_bucket: bucket,
  }),
  telegram_linked: z.object({}),
  notification_opened: z.object({
    channel: z.enum(['in_app', 'telegram']),
    type: z
      .string()
      .regex(/^[a-z_]+(\.[a-z_]+)*$/)
      .max(60), // a notification kind such as initiative.joined
  }),
  share_card_created: z.object({ format: z.enum(['story', 'post']), channel: z.enum(['native_share', 'download']) }),
  // Never the address, the message or the stack: they may hold a name, a code or a token.
  server_error: z.object({ route, route_type: z.enum(['render', 'route', 'action', 'proxy']), digest }),
  client_error: z.object({
    route,
    name: z
      .string()
      .max(60)
      .regex(/^[A-Za-z_$][\w$]*$/)
      .catch('Error'),
    digest,
  }),
} as const

export type EventName = keyof typeof EVENTS
export const isEventName = (name: string): name is EventName => Object.hasOwn(EVENTS, name)

/** The events a browser may send through trackClientEvent (P1 §5.6 item 11). */
export const CLIENT_EVENTS = [
  'portal_viewed',
  'app_opened',
  'onboarding_completed',
  'search_performed',
  'notification_opened',
  'share_card_created',
  'attendance_marked', // `mark_attendance` is a browser call (P3 §5.7)
  'client_error', // only through reportClientError, which has limits (P7 §5.10)
] as const satisfies readonly EventName[]
export type ClientEventName = (typeof CLIENT_EVENTS)[number]
export const isClientEvent = (name: string): name is ClientEventName =>
  (CLIENT_EVENTS as readonly string[]).includes(name)
