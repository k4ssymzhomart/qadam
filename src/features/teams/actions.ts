'use server'
// What students do with a team: open a call, apply, decide, leave, hand over the lead (P4 §5.5). The database decides
// every time: the RPCs and RLS check the rules again, and a write that comes back without a row was refused by RLS.
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import type { z } from 'zod'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { formError } from '@/features/works/field-errors'
import type { WorkStatus } from '@/features/works/types'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { isComplete } from './queries'
import * as S from './schemas'
import type { ApplicationStatus } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type NewTeam = Database['public']['Tables']['teams']['Insert']
type Problem = { code: string; message: string }
type Refused = { ok: false; error: AppError }

/** Refusals that say that the page shows something that is over: it is read again under the message. */
const OLD_PAGE: readonly string[] = [
  'already_in_another_team_for_hackathon',
  'already_member',
  'application_not_found',
  'new_owner_must_be_member',
  'only_verified_students',
  'role_full',
  'role_not_open',
  'team_frozen',
  'team_full',
  'team_not_found',
  'team_not_recruiting',
  'too_many_applications',
]

const refuse = (key: string, field?: string): Refused => ({ ok: false, error: { key, field } })
const outdated = (key: string, field?: string): Refused => {
  refresh()
  return refuse(key, field)
}
const failed = (scope: string, error: Problem): Refused => {
  console.error({ scope: `teams.${scope}`, code: error.code })
  if (OLD_PAGE.includes(error.message)) refresh()
  // The checks of the columns have no words of their own (docs/03 §3.8)
  return error.code === '23514' ? refuse('errors.invalid_input') : { ok: false, error: dbError(error) }
}
const DONE: ActionResult = { ok: true, data: undefined }

async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: { ok: false as const, error: formError(parsed.error) } }
  const viewer = await requireViewer()
  return { v: parsed.data, viewer, supabase: await createClient() }
}
const person = (v: Viewer) => ({ userId: v.id, role: v.role, schoolId: v.schoolId, grade: v.grade, locale: v.locale })

// The call ---------------------------------------------------------------------------------------------------

const EDITABLE: readonly WorkStatus[] = ['draft', 'needs_revision']
const LOST_FOR = 10 * 60_000

type RoleRow = { title: string; description: string | null; slots: number; sort_order: number }
const roleRow = (role: { title: string; slots: number; line: string | null }, sort_order: number): RoleRow => ({
  title: role.title,
  description: role.line,
  slots: role.slots,
  sort_order,
})
const sameRole = (a: RoleRow, b: RoleRow) =>
  a.title === b.title && a.description === b.description && a.slots === b.slots && a.sort_order === b.sort_order
const sameRoles = (a: RoleRow[], b: RoleRow[]) =>
  a.length === b.length && a.every((role) => b.some((other) => sameRole(role, other)))

/**
 * The team that an earlier tap has made while its answer was lost: mine, a few minutes old, with the same name and the
 * same roles, or without any when that attempt broke off half way. `teams.id` cannot be chosen by the client, so this is
 * how a second attempt finds the first one.
 */
async function lostTeam(supabase: Client, viewer: Viewer, name: string, roles: RoleRow[]) {
  const { data } = await supabase
    .from('teams')
    .select('id, team_roles(title, description, slots, sort_order), works!works_team_id_fkey(id)')
    .eq('owner_id', viewer.id)
    .eq('name', name)
    .gte('created_at', new Date(Date.now() - LOST_FOR).toISOString())
    .order('created_at', { ascending: false })
    .limit(5)
  return data?.find(
    (team) => team.works.length === 0 && (team.team_roles.length === 0 || sameRoles(team.team_roles, roles)),
  )
}

/**
 * Leads to the new team. `stay: true` answers its id instead: step 5 of the builder goes on with the next step.
 * The team, its roles and the link to the work are three writes; when a later one fails, the team goes again.
 */
export async function createTeamCall(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { stop, v, viewer, supabase } = await open(S.teamCallSchema, input)
  if (stop) return stop
  const stay = (input as { stay?: unknown }).stay === true
  const arrive = (id: string): ActionResult<{ id: string }> => {
    if (stay) return { ok: true, data: { id } }
    refresh() // «back» leads to a list that has the new team
    redirect(`/teams/${id}`)
  }

  if (v.workId) {
    const { data: work, error } = await supabase
      .from('works')
      .select('author_id, status, author_display, team_id')
      .eq('id', v.workId)
      .maybeSingle()
    if (error) return failed('create.work', error)
    if (!work || work.author_id !== viewer.id) return refuse('errors.forbidden')
    // The first tap went through: a work has one team.
    if (work.team_id) return arrive(work.team_id)
    if (!EDITABLE.includes(work.status)) return outdated('errors.forbidden')
    if (work.author_display === 'anonymous') return refuse('projects.builder.anonymousNoTeam')
  }

  const roles = v.roles.map(roleRow)
  const lost = await lostTeam(supabase, viewer, v.name, roles)
  let id = lost?.id
  if (!id) {
    // `owner_id` and `school_id` come from the trigger: the table does not take them from a person.
    const row: Partial<NewTeam> = { name: v.name, description: v.about, visibility: 'school' }
    const { data, error } = await supabase
      .from('teams')
      .insert(row as NewTeam)
      .select('id')
      .single()
    if (error) return failed('create', error)
    id = data.id
  }
  const teamId = id

  /** Deleting the team empties `works.team_id` too. If even that fails, the next attempt finds the team and finishes it. */
  const undo = async (answer: Refused) => {
    if (!lost) {
      const { error } = await supabase.from('teams').delete().eq('id', teamId)
      if (error) console.error({ scope: 'teams.create.undo', code: error.code })
    }
    return answer
  }

  const complete = lost !== undefined && lost.team_roles.length > 0
  if (!complete) {
    const { error } = await supabase.from('team_roles').insert(roles.map((role) => ({ ...role, team_id: teamId })))
    if (error) return undo(failed('create.roles', error))
  }
  if (v.workId) {
    const { data, error } = await supabase
      .from('works')
      .update({ team_id: teamId })
      .eq('id', v.workId)
      .is('team_id', null)
      .neq('author_display', 'anonymous')
      .in('status', EDITABLE)
      .select('id')
    if (error) return undo(failed('create.link', error))
    if (data.length === 0) return undo(outdated('errors.forbidden'))
  }
  if (!complete) await track('team_call_opened', { context: v.context, roles_count: roles.length }, person(viewer))
  return arrive(teamId)
}

/** «Изменить роли». Roles that somebody else has added meanwhile stay as they are. */
export async function updateTeamRoles(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.teamRolesSchema, input)
  if (stop) return stop
  const { data: team, error } = await supabase
    .from('teams')
    .select(
      'owner_id, team_members(user_id, is_lead), team_roles(id, title, description, slots, sort_order, filled_count)',
    )
    .eq('id', v.teamId)
    .maybeSingle()
  if (error) return failed('roles', error)
  if (!team) return outdated('errors.team_not_found')
  const leads = team.owner_id === viewer.id || team.team_members.some((m) => m.user_id === viewer.id && m.is_lead)
  if (!leads) return outdated('errors.forbidden')

  const now = new Map(team.team_roles.map((role) => [role.id, role]))
  const removed = v.removeIds.filter((id) => now.has(id))
  const known = new Set([...removed, ...v.roles.map((role) => role.id)])
  /** Roles that the form does not know: another lead has added them, or an earlier press whose answer was lost */
  const left = team.team_roles.filter(({ id }) => !known.has(id))
  const wanted = v.roles.map((role, i) => {
    const same = role.id ? -1 : left.findIndex(({ title }) => title === role.title)
    const old = role.id ? now.get(role.id) : left.splice(same, same < 0 ? 0 : 1)[0]
    return { old, row: roleRow(role, i) }
  })
  if (left.length + wanted.length > S.TEAM_ROLES_MAX) {
    refresh()
    const values = { n: String(S.TEAM_ROLES_MAX) }
    return { ok: false, error: { key: 'teams.sheet.rolesMax', field: 'roles', values } }
  }
  const taken = () => outdated('teams.slotsBelowFilled', 'roles')
  if (removed.some((id) => now.get(id)!.filled_count > 0)) return taken()
  if (wanted.some(({ old, row }) => old && row.slots < old.filled_count)) return taken()

  /** 23514: somebody was accepted between the look above and this write. */
  const late = (scope: string, problem: Problem) => {
    if (problem.code === '23514') return taken()
    refresh()
    return failed(scope, problem)
  }

  if (removed.length > 0) {
    const { data, error: kept } = await supabase
      .from('team_roles')
      .delete()
      .eq('team_id', v.teamId)
      .in('id', removed)
      .eq('filled_count', 0)
      .select('id')
    if (kept) return late('roles.remove', kept)
    if (data.length < removed.length) return taken()
  }
  // A role with one more place has to open again; whoever reads `is_open` also compares the places.
  const changes = wanted.flatMap(({ old, row }) => (old && !sameRole(old, row) ? [{ id: old.id, row }] : []))
  const answers = await Promise.all(
    changes.map(({ id, row }) =>
      supabase
        .from('team_roles')
        .update({ ...row, is_open: true })
        .eq('id', id)
        .eq('team_id', v.teamId)
        .select('id'),
    ),
  )
  for (const answer of answers) {
    if (answer.error) return late('roles.update', answer.error)
    if (answer.data.length === 0) return outdated('errors.forbidden')
  }
  const added = wanted.filter(({ old }) => !old).map(({ row }) => ({ ...row, team_id: v.teamId }))
  if (added.length > 0) {
    const { error: refused } = await supabase.from('team_roles').insert(added)
    if (refused) return late('roles.add', refused)
  }
  refresh()
  return DONE
}

/** «Закрыть набор» and «Открыть набор снова» */
export async function setRecruiting(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.recruitingSchema, input)
  if (stop) return stop
  if (v.isRecruiting) {
    const { data: place } = await supabase
      .from('hackathon_teams')
      .select('hackathons!hackathon_teams_hackathon_id_fkey(status)')
      .eq('team_id', v.teamId)
      .maybeSingle()
    const status = place?.hackathons?.status
    if (status && status !== 'announced' && status !== 'registration_open') return outdated('errors.team_frozen')
  }
  const { data, error } = await supabase
    .from('teams')
    .update({ is_recruiting: v.isRecruiting })
    .eq('id', v.teamId)
    .select('id')
  if (error) return failed('recruiting', error)
  if (data.length === 0) return outdated('errors.forbidden')
  refresh()
  return DONE
}

// Applications -----------------------------------------------------------------------------------------------

/** What the application says now; a repeated tap must not count twice. */
const statusOf = async (supabase: Client, applicationId: string): Promise<ApplicationStatus | undefined> => {
  const { data } = await supabase.from('team_applications').select('status').eq('id', applicationId).maybeSingle()
  return data?.status
}

export async function applyToTeam(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { stop, v, viewer, supabase } = await open(S.applySchema, input)
  if (stop) return stop
  const [{ data: waiting }, { data: team }] = await Promise.all([
    supabase
      .from('team_applications')
      .select('id')
      .eq('team_id', v.teamId)
      .eq('applicant_id', viewer.id)
      .eq('status', 'pending')
      .maybeSingle(),
    supabase
      .from('teams')
      .select(
        `team_roles(is_open, slots, filled_count), team_members(user_id),
        hackathon_teams(hackathons!hackathon_teams_hackathon_id_fkey(status, max_team_size))`,
      )
      .eq('id', v.teamId)
      .maybeSingle(),
  ])
  // The first tap went through: the application is there, and it was counted.
  if (waiting) {
    refresh()
    return { ok: true, data: { id: waiting.id } }
  }
  if (team && isComplete(team, team.hackathon_teams?.hackathons)) return outdated('errors.team_not_recruiting')

  const apply = () =>
    supabase.rpc('apply_to_team', {
      p_team_id: v.teamId,
      p_team_role_id: v.teamRoleId,
      p_message: v.message ?? undefined,
    })
  // Two taps at once: the second one meets the unique index and then gets the id of the first.
  const first = await apply()
  const { data, error } = first.error?.code === '23505' ? await apply() : first
  if (error) return failed('apply', error)
  await track('team_application', { action: 'sent' }, person(viewer))
  after(flushTelegram)
  refresh()
  return { ok: true, data: { id: data } }
}

export async function withdrawApplication(input: unknown): Promise<ActionResult<{ status: ApplicationStatus }>> {
  const { stop, v, viewer, supabase } = await open(S.applicationIdSchema, input)
  if (stop) return stop
  const before = await statusOf(supabase, v.applicationId)
  const { data: status, error } = await supabase.rpc('withdraw_application', { p_application_id: v.applicationId })
  if (error) return failed('withdraw', error)
  // The lead was faster: the page then shows the decision.
  if (status !== 'withdrawn') return outdated('errors.application_not_found')
  if (before === 'pending') await track('team_application', { action: 'withdrawn' }, person(viewer))
  refresh()
  return { ok: true, data: { status } }
}

export async function decideApplication(input: unknown): Promise<ActionResult<{ status: ApplicationStatus }>> {
  const { stop, v, viewer, supabase } = await open(S.decideSchema, input)
  if (stop) return stop
  const asked = v.accept ? 'accepted' : 'declined'
  const before = await statusOf(supabase, v.applicationId)
  const { data: status, error } = await supabase.rpc('decide_application', {
    p_application_id: v.applicationId,
    p_accept: v.accept,
  })
  if (error) return failed('decide', error)
  // Withdrawn meanwhile, or decided the other way in another tab
  if (status !== asked) return outdated('errors.application_not_found')
  if (before === 'pending') {
    await track('team_application', { action: asked }, person(viewer))
    after(flushTelegram)
  }
  refresh()
  return { ok: true, data: { status } }
}

// Members ----------------------------------------------------------------------------------------------------

/** Nothing deleted: either an earlier tap has done it, or RLS refused and the person is still there. */
async function endMembership(supabase: Client, scope: string, teamId: string, userId: string): Promise<ActionResult> {
  const { data, error } = await supabase
    .from('team_members')
    .delete()
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .select('team_id')
  if (error) return failed(scope, error)
  if (data.length === 0) {
    const { data: still, error: unread } = await supabase
      .from('team_members')
      .select('user_id')
      .eq('team_id', teamId)
      .eq('user_id', userId)
      .maybeSingle()
    if (unread) return failed(scope, unread)
    if (still) return outdated('errors.forbidden')
  }
  refresh()
  return DONE
}

/** The owner is told to hand over the lead first (`errors.owner_cannot_leave`). */
export async function leaveTeam(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.teamIdSchema, input)
  if (stop) return stop
  return endMembership(supabase, 'leave', v.teamId, viewer.id)
}

export async function removeMember(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.memberSchema, input)
  if (stop) return stop
  return endMembership(supabase, 'remove', v.teamId, v.userId)
}

export async function transferLead(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.transferSchema, input)
  if (stop) return stop
  const { error } = await supabase.rpc('transfer_team_ownership', { p_team_id: v.teamId, p_new_owner: v.newOwnerId })
  if (error) {
    const { data: team } = await supabase.from('teams').select('owner_id').eq('id', v.teamId).maybeSingle()
    // Anything else than «the first tap went through, the team is no longer mine» stays a refusal.
    if (error.message !== 'forbidden' || team?.owner_id !== v.newOwnerId) return failed('transfer', error)
  }
  refresh()
  return DONE
}
