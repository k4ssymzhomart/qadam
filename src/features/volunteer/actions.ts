'use server'
// What people do with an action: join, propose, publish, cancel (P3 §5.7). The database decides every time: the RPCs
// and RLS check the rules again, and a write that comes back without a row was refused by RLS.
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import type { z } from 'zod'
import { defaultGrantExpiry } from '@/features/admin/grant-expiry'
import { bucket } from '@/features/analytics/buckets'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { parseAlmatyLocal } from '@/lib/dates'
import { dbError, type ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { parseFeedFilters } from './feed-filters'
import { countFeed } from './queries'
import * as S from './schemas'
import type { InitiativeFormat, InitiativeStatus, InitiativeVisibility, JoinResult } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type Columns = Database['public']['Tables']['initiatives']['Update']
const staff = (v: Viewer) => v.isStaff || v.isAdmin

const refuse = (key: string, field?: string) => ({ ok: false as const, error: { key, field } satisfies S.FormError })
/** Every wrong field once, so a form can mark all of them; a rule with copy of its own names the key in `params`. */
const invalid = (error: z.ZodError): { ok: false; error: S.FormError } => {
  const problems = new Map<string | undefined, S.FieldProblem>()
  for (const issue of error.issues) {
    const field = issue.path[0]?.toString()
    if (problems.has(field)) continue
    const rule = issue.code === 'custom' ? (issue.params as Omit<S.FieldProblem, 'field'> | undefined) : undefined
    problems.set(field, {
      key: rule?.key ?? S.FIELD_ERRORS[field ?? ''] ?? 'errors.invalid_input',
      field,
      ...(rule?.values && { values: rule.values }),
    })
  }
  const [first, ...more] = problems.values()
  return { ok: false, error: { ...first!, ...(more.length > 0 && { more }) } }
}
const failed = (scope: string, error: { code: string; message: string }) => {
  console.error({ scope: `volunteer.${scope}`, code: error.code })
  return { ok: false as const, error: dbError(error) }
}
/** The page behind the sheet shows the new state; `notify` = the database wrote a notification. */
function changed({ notify }: { notify: boolean }) {
  if (notify) after(flushTelegram)
  refresh()
}
const DONE: ActionResult = { ok: true, data: undefined }

async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: invalid(parsed.error) }
  const viewer = await requireViewer()
  return { v: parsed.data, viewer, supabase: await createClient() }
}

const person = (v: Viewer) => ({ userId: v.id, role: v.role, schoolId: v.schoolId, grade: v.grade, locale: v.locale })
const BEFORE_START = [0, 2, 24]
const COUNTS = [0, 1, 6, 21, 51]
const hoursBefore = (startsAt: string) => bucket((Date.parse(startsAt) - Date.now()) / 3_600_000, BEFORE_START)

const startsAt = async (supabase: Client, initiativeId: string) => {
  const { data } = await supabase.from('initiatives').select('starts_at').eq('id', initiativeId).maybeSingle()
  return data?.starts_at
}

/** «Показать {n}» for filters that are chosen in the sheet and not applied yet. */
export async function countInitiatives(input: unknown): Promise<ActionResult<{ count: number }>> {
  const { stop, v, viewer } = await open(S.FeedAddress, input)
  if (stop) return stop
  const params = new URLSearchParams(v.query)
  const filters = parseFeedFilters(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])))
  return { ok: true, data: { count: await countFeed(filters, viewer) } }
}

// Joining ----------------------------------------------------------------------------------------------------

export async function joinInitiative(input: unknown): Promise<ActionResult<JoinResult>> {
  const { stop, v, viewer, supabase } = await open(S.JoinInput, input)
  if (stop) return stop
  const { data, error } = await supabase.rpc('join_initiative', { p_initiative_id: v.initiativeId }).single()
  if (error) return failed('join', error)
  await track('initiative_joined', { result: data.status, entry: v.entry }, person(viewer))
  changed({ notify: true })
  // A tap on a card that is out of date answers with the place this student already has.
  return { ok: true, data: { status: data.status, position: data.waitlist_position ?? null } }
}

export async function leaveInitiative(input: unknown): Promise<ActionResult<{ promoted: number }>> {
  const { stop, v, viewer, supabase } = await open(S.InitiativeId, input)
  if (stop) return stop
  const [start, { data, error }] = await Promise.all([
    startsAt(supabase, v.initiativeId),
    supabase.rpc('leave_initiative', { p_initiative_id: v.initiativeId }).single(),
  ])
  if (error) return failed('leave', error)
  if (start)
    await track('signup_cancelled', { by: 'student', hours_before_start_bucket: hoursBefore(start) }, person(viewer))
  changed({ notify: true })
  return { ok: true, data: { promoted: data.promoted } }
}

export async function disputeHours(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.DisputeInput, input)
  if (stop) return stop
  const { error } = await supabase.rpc('dispute_hours', { p_signup_id: v.signupId, p_message: v.message })
  if (error) return failed('dispute', error)
  changed({ notify: true })
  return DONE
}

/** «Обновить код»: the old QR stops working everywhere. */
export async function rotateParticipantToken(): Promise<ActionResult> {
  await requireViewer()
  const { error } = await (await createClient()).rpc('rotate_participant_token')
  if (error) return failed('token', error)
  changed({ notify: false })
  return DONE
}

// Proposing and publishing -----------------------------------------------------------------------------------

type Published = { format: InitiativeFormat; capacity: number | null; visibility: InitiativeVisibility }
const trackPublished = (a: Published, origin: 'teacher' | 'student_proposal', viewer: Viewer) =>
  track(
    'initiative_published',
    // An action has at least one place, so "0" is left for «Без ограничения».
    { format: a.format, origin, capacity_bucket: bucket(a.capacity ?? 0, COUNTS), visibility: a.visibility },
    person(viewer),
  )

/** Until the end of the day after the action, unless the curator chose another end. */
async function grantForInitiative(supabase: Client, userId: string, initiativeId: string, until: Date | null) {
  if (!until) return { code: 'expired', message: 'attendance_window_closed' }
  const { error } = await supabase.rpc('grant_coordinator', {
    p_user_id: userId,
    p_scope: 'initiative',
    p_scope_id: initiativeId,
    p_expires_at: until.toISOString(),
  })
  return error
}

const columnsOf = (v: S.ProposalInput | S.ActionInput) => ({
  title: v.title,
  summary: v.summary,
  description: v.description,
  category: v.category,
  format: v.format,
  starts_at: v.startsAt,
  ends_at: v.endsAt,
  location: v.location,
  online_url: v.onlineUrl,
  off_campus: v.offCampus,
  capacity: v.capacity,
  waitlist_enabled: v.waitlistEnabled,
  grade_min: v.gradeMin,
  grade_max: v.gradeMax,
})
const duration = (row: { starts_at: string; ends_at: string }) => Date.parse(row.ends_at) - Date.parse(row.starts_at)
const EDITABLE = ['draft', 'pending_approval', 'published'] as const satisfies readonly InitiativeStatus[]

/**
 * Both forms. `publish` and `submit` mean the same step, and the role decides which one it is: the school publishes, a
 * student sends the action to a teacher.
 */
export async function saveInitiative(input: unknown): Promise<S.SaveResult> {
  const { stop, v: target, viewer, supabase } = await open(S.SaveTarget, input)
  if (stop) return stop
  if (!staff(viewer) && viewer.role !== 'student') return refuse('errors.forbidden')
  if (viewer.role === 'student' && !viewer.isStudentMember) return refuse('errors.only_verified_students')
  if (!target.id && !viewer.schoolId) return refuse('errors.school_required')

  const { data: row, error: unread } = target.id
    ? await supabase
        .from('initiatives')
        .select('status, registered_count, proposed_by_student, starts_at, ends_at, partner_ids')
        .eq('id', target.id)
        .maybeSingle()
    : { data: null, error: null }
  if (unread) return failed('read', unread)
  // A completed or cancelled action is history: its hours and certificates refer to it.
  if (target.id && !EDITABLE.some((status) => status === row?.status)) return refuse('errors.forbidden')

  const published = row?.status === 'published'
  const rules = { published, registered: row?.registered_count ?? 0, now: new Date() }
  let values: S.ProposalInput | S.ActionInput
  let columns: Columns
  let coordinators: string[] = []
  if (staff(viewer)) {
    const form = S.actionInput(rules).safeParse(input)
    if (!form.success) return invalid(form.error)
    const v = (values = form.data)
    if (v.partnerId && !row?.partner_ids.includes(v.partnerId)) {
      const { data: partner } = await supabase
        .from('partners')
        .select('id')
        .eq('id', v.partnerId)
        .eq('is_active', true)
        .maybeSingle()
      if (!partner) return refuse('errors.invalid_input', 'partnerId')
    }
    coordinators = [...new Set(v.coordinatorIds)]
    columns = {
      ...columnsOf(v),
      adult_on_site: v.adultOnSite,
      visibility: v.visibility,
      partner_ids: v.partnerId ? [v.partnerId] : [],
      // Only a new length changes the hours of a published action: the approving teacher may have set others.
      ...(!(row && published && duration(row) === v.durationHours * 3_600_000) && { hours_awarded: v.durationHours }),
      ...((viewer.isSchoolAdmin || viewer.isAdmin) && { organized_by_school: v.organizedBySchool }),
    }
  } else {
    const form = S.proposalInput(rules).safeParse(input)
    if (!form.success) return invalid(form.error)
    values = form.data
    columns = { ...columnsOf(values), visibility: 'school', preferred_curator_id: form.data.preferredCuratorId }
  }

  const saved = target.id
    ? await supabase
        .from('initiatives')
        .update(columns)
        .eq('id', target.id)
        .in('status', [...EDITABLE])
        .select('id, status')
    : await supabase
        .from('initiatives')
        .insert({
          ...columns,
          school_id: viewer.schoolId!,
          title: values.title,
          starts_at: values.startsAt,
          ends_at: values.endsAt,
        })
        .select('id, status')
  if (saved.error) return failed('save', saved.error)
  const draft = saved.data[0]
  if (!draft) return refuse('errors.forbidden')

  const wanted = staff(viewer) ? 'published' : 'pending_approval'
  if (target.intent === 'draft' || draft.status === wanted) {
    changed({ notify: published }) // participants hear about a new time or place
    return { ok: true, data: { ...draft, coordinatorsFailed: 0 } }
  }

  const { data: status, error } = await supabase.rpc('set_initiative_status', {
    p_initiative_id: draft.id,
    p_status: wanted,
    // The hours of a proposal can only be set together with the approval.
    ...(staff(viewer) && row?.proposed_by_student && { p_hours: values.durationHours }),
  })
  if (error) {
    const { error: reason } = failed('status', error)
    const field = error.message === 'adult_on_site_required' ? 'adultOnSite' : undefined
    return { ok: false, error: { ...reason, field }, draftId: draft.id }
  }

  let coordinatorsFailed = 0
  if (status === 'published') {
    const until = defaultGrantExpiry({ scope: 'initiative', endsAt: values.endsAt })
    const grants = await Promise.all(coordinators.map((id) => grantForInitiative(supabase, id, draft.id, until)))
    for (const refused of grants) if (refused) failed('grant', refused)
    coordinatorsFailed = grants.filter(Boolean).length
    const visibility = 'visibility' in values ? values.visibility : 'school'
    await trackPublished({ ...values, visibility }, row?.proposed_by_student ? 'student_proposal' : 'teacher', viewer)
  }
  changed({ notify: true })
  return { ok: true, data: { id: draft.id, status, coordinatorsFailed } }
}

/** Somebody else was faster: the list behind the sheet shows what they decided. */
const decided = () => {
  refresh()
  return refuse('teacher.initiatives.decided')
}

/** `grantFailed`: approved, but the organiser could not become a coordinator. */
export async function decideProposal(
  input: unknown,
): Promise<ActionResult<{ status: InitiativeStatus; grantFailed: boolean }>> {
  const { stop, v, viewer, supabase } = await open(S.ProposalDecision, input)
  if (stop) return stop
  if (!staff(viewer)) return refuse('errors.forbidden')
  const { data: row, error: unread } = await supabase
    .from('initiatives')
    .select('status, created_by, ends_at, format, capacity, visibility')
    .eq('id', v.initiativeId)
    .maybeSingle()
  if (unread) return failed('read', unread)
  if (!row) return refuse('errors.forbidden')
  // The RPC accepts a status that is already there, so a second approval would look like the first one.
  if (row.status !== 'pending_approval') return decided()

  if (v.decision === 'approve' && v.adultOnSite !== undefined) {
    const { data, error } = await supabase
      .from('initiatives')
      .update({ adult_on_site: v.adultOnSite })
      .eq('id', v.initiativeId)
      .eq('status', 'pending_approval')
      .select('id')
    if (error) return failed('adult', error)
    if (data.length === 0) return decided()
  }
  const { data: status, error } = await supabase.rpc('set_initiative_status', {
    p_initiative_id: v.initiativeId,
    ...(v.decision === 'approve'
      ? { p_status: 'published', ...(v.hours !== undefined && { p_hours: v.hours }) }
      : { p_status: 'draft', p_reason: v.reason }),
  })
  if (error?.message === 'invalid_transition') return decided()
  if (error) {
    const answer = failed('decide', error)
    const field = error.message === 'adult_on_site_required' ? 'adultOnSite' : undefined
    return { ...answer, error: { ...answer.error, field } }
  }

  let grantFailed = false
  if (v.decision === 'approve') {
    if (v.grantOrganizer) {
      const until = defaultGrantExpiry({ scope: 'initiative', endsAt: row.ends_at })
      const refused = row.created_by
        ? await grantForInitiative(supabase, row.created_by, v.initiativeId, until)
        : { code: 'deleted', message: 'user_not_found' }
      if (refused) failed('grant', refused)
      grantFailed = refused !== null
    }
    await trackPublished(row, 'student_proposal', viewer)
  }
  changed({ notify: true })
  return { ok: true, data: { status, grantFailed } }
}

export async function cancelInitiative(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.CancelInput, input)
  if (stop) return stop
  const start = await startsAt(supabase, v.initiativeId)
  const { error } = await supabase.rpc('set_initiative_status', {
    p_initiative_id: v.initiativeId,
    p_status: 'cancelled',
    p_reason: v.reason,
  })
  if (error) return failed('cancel', error)
  if (start)
    await track('signup_cancelled', { by: 'organiser', hours_before_start_bucket: hoursBefore(start) }, person(viewer))
  changed({ notify: true })
  return DONE
}

export async function deleteDraft(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.InitiativeId, input)
  if (stop) return stop
  const { data, error } = await supabase
    .from('initiatives')
    .delete()
    .eq('id', v.initiativeId)
    .eq('status', 'draft')
    .select('id')
  if (error) return failed('delete', error)
  if (data.length === 0) return refuse('errors.forbidden')
  // Its own page is gone.
  redirect(viewer.role === 'student' ? '/volunteer?seg=mine' : '/teacher/initiatives')
}

// Coordinators ----------------------------------------------------------------------------------------------

const YEAR = 366 * 86_400_000

export async function grantInitiativeCoordinator(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.GrantInput, input)
  if (stop) return stop
  let until: Date | null
  if (v.expiresAt === undefined) {
    const { data: row } = await supabase.from('initiatives').select('ends_at').eq('id', v.initiativeId).maybeSingle()
    until = defaultGrantExpiry({ scope: 'initiative', endsAt: row?.ends_at ?? null })
  } else until = parseAlmatyLocal(v.expiresAt)
  const ahead = until ? until.getTime() - Date.now() : 0
  if (ahead <= 0 || ahead > YEAR) return refuse('teacher.school.untilInvalid', 'expiresAt')

  const error = await grantForInitiative(supabase, v.userId, v.initiativeId, until)
  if (error) return failed('grant', error)
  changed({ notify: true })
  return DONE
}

export async function revokeCoordinatorGrant(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.GrantId, input)
  if (stop) return stop
  const { error } = await supabase.rpc('revoke_coordinator', { p_grant_id: v.grantId })
  if (error) return failed('revoke', error)
  changed({ notify: true })
  return DONE
}
