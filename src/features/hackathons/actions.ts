'use server'
// What organisers and teams do with a hackathon (P4 §5.5). The database decides every time: the RPCs and RLS check the
// rules again, and a write that comes back without a row was refused by RLS.
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getLocale } from 'next-intl/server'
import type { z } from 'zod'
import { track } from '@/features/analytics/track'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { formError } from '@/features/works/field-errors'
import { readWorkLinks } from '@/features/works/links'
import { getWorkForm } from '@/features/works/queries'
import { checkMaterials, DRAFT_CHANGED, signedOf } from '@/features/works/schemas'
import type { WorkForm, WorkStatus } from '@/features/works/types'
import type { Locale } from '@/i18n/locales'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { finishSchema, type FinishedHackathon } from './places'
import { formValues, HACKATHON_FORM, lockedFields } from './queries'
import * as S from './schemas'
import { closesAt, takesMaterials } from './state'
import type { HackathonFormValues, HackathonStatus, OrganiserStatus } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type Refused = { ok: false; error: AppError }

/** Refusals that say that the page shows something that is over: it is read again under the message. */
const OLD_PAGE: readonly string[] = [
  'hackathon_full',
  'hackathon_not_found',
  'invalid_transition',
  'member_in_another_team',
  'registration_closed',
  'submission_closed',
  'team_already_registered',
  'team_not_registered',
  'team_size_out_of_range',
  'work_must_belong_to_team',
]

const refuse = (key: string, field?: string, values?: AppError['values']): Refused => ({
  ok: false,
  error: { key, field, ...(values && { values }) },
})
const outdated = (key: string, field?: string): Refused => {
  refresh()
  return refuse(key, field)
}
const failed = (scope: string, error: { code: string; message: string }): Refused => {
  console.error({ scope: `hackathons.${scope}`, code: error.code })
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

// The announcement -------------------------------------------------------------------------------------------

type Values = z.output<typeof S.hackathonSchema>
type Columns = Database['public']['Tables']['hackathons']['Update']

const columnsOf = (v: Values) => ({
  title: v.title,
  summary: v.summary,
  description: v.description,
  partner_id: v.partnerId,
  visibility: v.visibility,
  registration_opens_at: v.registrationOpensAt,
  registration_closes_at: v.registrationClosesAt,
  starts_at: v.startsAt,
  ends_at: v.endsAt,
  submission_deadline: v.submissionDeadline,
  min_team_size: v.minTeamSize,
  max_team_size: v.maxTeamSize,
  max_teams: v.maxTeams,
})
type Column = keyof ReturnType<typeof columnsOf>
/** The field of the form behind each column */
const FIELD_OF: Record<Column, keyof HackathonFormValues> = {
  title: 'title',
  summary: 'summary',
  description: 'description',
  partner_id: 'partnerId',
  visibility: 'visibility',
  registration_opens_at: 'registrationOpensAt',
  registration_closes_at: 'registrationClosesAt',
  starts_at: 'startsAt',
  ends_at: 'endsAt',
  submission_deadline: 'submissionDeadline',
  min_team_size: 'minTeamSize',
  max_team_size: 'maxTeamSize',
  max_teams: 'maxTeams',
}
const TIMES: readonly Column[] = [
  'registration_opens_at',
  'registration_closes_at',
  'starts_at',
  'ends_at',
  'submission_deadline',
]
/** The form knows minutes: the seconds that a row may hold are no change. */
const minute = (time: unknown) => (typeof time === 'string' ? Math.floor(Date.parse(time) / 60_000) : null)
const differs = (column: Column, a: unknown, b: unknown) => (TIMES.includes(column) ? minute(a) !== minute(b) : a !== b)
const isAhead = (time: string | null | undefined) => Date.parse(time ?? '') > Date.now()

/** RLS shows the active partners, but a foreign key would take any. */
async function knownPartner(supabase: Client, partnerId: string | null) {
  if (!partnerId) return true
  const { data } = await supabase.from('partners').select('id').eq('id', partnerId).maybeSingle()
  return data !== null
}

/** Teams that are registered keep their place and their people. */
async function fitsTeams(
  supabase: Client,
  id: string,
  limits: { max_team_size: number; max_teams: number | null },
): Promise<Refused | null> {
  const { data, error } = await supabase
    .from('hackathon_teams')
    .select('team_id, teams(team_members(user_id))')
    .eq('hackathon_id', id)
  if (error) return failed('save.teams', error)
  const biggest = Math.max(0, ...data.map((row) => row.teams?.team_members.length ?? 0))
  if (limits.max_team_size < biggest)
    return refuse('hackathons.builder.errMaxBelowTeam', 'maxTeamSize', { n: String(biggest) })
  if (limits.max_teams !== null && limits.max_teams < data.length)
    return refuse('hackathons.builder.errMaxTeamsBelow', 'maxTeams', { n: String(data.length) })
  return null
}

/**
 * Writes what this person has changed, as long as the hackathon still has the status that was checked. The form may be
 * older than the row: a field that `changed` does not name stays as a colleague has saved it, and the rules are checked
 * on what the hackathon will be.
 */
async function saveEdit(
  supabase: Client,
  viewer: Viewer,
  id: string,
  v: Values,
): Promise<Refused | { ok: true; status: HackathonStatus }> {
  const { data: row, error } = await supabase.from('hackathons').select(HACKATHON_FORM).eq('id', id).maybeSingle()
  if (error) return failed('save.read', error)
  if (!row) return refuse('errors.hackathon_not_found')
  if (row.school_id !== viewer.schoolId) return refuse('errors.forbidden')

  const all = columnsOf(v)
  const changed = (Object.keys(all) as Column[])
    .filter((column) => v.changed?.includes(FIELD_OF[column]) ?? true)
    .filter((column) => differs(column, all[column], row[column]))
  const locked = lockedFields(row.status)
  const late = changed.find((column) => locked.includes(FIELD_OF[column]))
  if (late) return outdated('hackathons.builder.errLocked', FIELD_OF[late])
  if (changed.includes('partner_id') && !(await knownPartner(supabase, v.partnerId)))
    return refuse('errors.invalid_input', 'partnerId')

  const columns: Columns = Object.fromEntries(changed.map((column) => [column, all[column]]))
  const next = { ...row, ...columns }
  const [wrong, ...more] = Object.entries(S.checkHackathon(formValues(next))).map(([field, e]) => ({ ...e, field }))
  if (wrong) {
    refresh() // it does not fit what a colleague has saved: the form shows that now
    return { ok: false, error: { ...wrong, ...(more.length > 0 && { more }) } as AppError }
  }
  if (row.status === 'registration_open' && (changed.includes('max_team_size') || changed.includes('max_teams'))) {
    const refused = await fitsTeams(supabase, id, next)
    if (refused) return refused
  }
  // While the teams work, the time for their materials may move, but not into the past: nobody would have known.
  const closes = closesAt(next)
  if (row.status === 'in_progress' && minute(closes) !== minute(closesAt(row)) && !isAhead(closes))
    return refuse('hackathons.builder.errDeadlinePast', next.submission_deadline ? 'submissionDeadline' : 'endsAt')

  if (changed.length > 0) {
    const { data, error: refused } = await supabase
      .from('hackathons')
      .update(columns)
      .eq('id', id)
      .eq('status', row.status)
      .select('id')
    if (refused) return failed('save.update', refused)
    if (data.length === 0) return outdated('errors.invalid_transition')
  }
  return { ok: true, status: row.status }
}

const LOST_FOR = 10 * 60_000
/** The hackathon that an earlier tap has published while its answer was lost: a second one would confuse a whole school. */
async function savedBefore(supabase: Client, viewer: Viewer, v: Values): Promise<string | null> {
  const { data } = await supabase
    .from('hackathons')
    .select('id')
    .eq('created_by', viewer.id)
    .eq('title', v.title)
    .eq('starts_at', new Date(v.startsAt).toISOString())
    .gte('created_at', new Date(Date.now() - LOST_FOR).toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data?.id ?? null
}

/**
 * «Опубликовать» and «Сохранить»; leads to the page of the hackathon. Verified staff only. `savedId` comes with an error
 * when the hackathon exists but its registration did not open: the builder says so and leads there.
 */
export async function saveHackathon(input: unknown): Promise<ActionResult | (Refused & { savedId?: string })> {
  const { stop, v, viewer, supabase } = await open(S.hackathonSchema, input)
  if (stop) return stop
  if (!viewer.isStaff) return refuse('errors.forbidden')
  // Opened outside its window, the registration would call a whole school to a button that does not work
  if (v.openRegistrationNow && !v.id) {
    if (isAhead(v.registrationOpensAt)) return refuse('hackathons.builder.openNowLater', 'registrationOpensAt')
    if (!isAhead(v.registrationClosesAt ?? v.startsAt))
      return refuse(
        'hackathons.builder.errRegistrationPast',
        v.registrationClosesAt ? 'registrationClosesAt' : 'startsAt',
      )
  }

  let id = v.id ?? (await savedBefore(supabase, viewer, v))
  let status: HackathonStatus = 'announced'
  if (id) {
    const saved = await saveEdit(supabase, viewer, id, v)
    if (!saved.ok) return saved
    status = saved.status
  } else {
    if (!(await knownPartner(supabase, v.partnerId))) return refuse('errors.invalid_input', 'partnerId')
    // The trigger sets the school and the author, whatever is written here.
    const { data, error } = await supabase
      .from('hackathons')
      .insert({ ...columnsOf(v), school_id: viewer.schoolId! })
      .select('id')
      .single()
    if (error) return failed('create', error)
    id = data.id
  }
  if (v.openRegistrationNow && !v.id && status === 'announced') {
    const { error } = await supabase.rpc('set_hackathon_status', { p_hackathon_id: id, p_status: 'registration_open' })
    if (error) {
      failed('create.open', error)
      return { ...outdated('hackathons.builder.openFailed'), savedId: id }
    }
    after(flushTelegram)
  }
  // The page takes the place of the form: «back» must not lead to a form that is done with, but to a list as it is now
  refresh()
  redirect(`/hackathons/${id}`, 'replace')
}

/** Only while it is announced: later, teams have registered. Leads to the list. */
export async function deleteHackathon(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.hackathonIdSchema, input)
  if (stop) return stop
  if (!viewer.isStaff) return refuse('errors.forbidden')
  const { data, error } = await supabase
    .from('hackathons')
    .delete()
    .eq('id', v.id)
    .eq('status', 'announced')
    .select('id')
  if (error) return failed('delete', error)
  if (data.length === 0) {
    const { data: row, error: unread } = await supabase.from('hackathons').select('status').eq('id', v.id).maybeSingle()
    if (unread) return failed('delete', unread)
    // No row: the first tap went through.
    if (row) return outdated(row.status === 'announced' ? 'errors.forbidden' : 'hackathons.builder.errDelete')
  }
  refresh()
  redirect('/teacher/hackathons', 'replace')
}

/** One step forward; `finished` belongs to P7. */
export async function setHackathonStatus(input: unknown): Promise<ActionResult<{ status: OrganiserStatus }>> {
  const { stop, v, supabase } = await open(S.hackathonStatusSchema, input)
  if (stop) return stop
  const { data: row, error: unread } = await supabase
    .from('hackathons')
    .select('status, registration_opens_at, registration_closes_at, starts_at')
    .eq('id', v.hackathonId)
    .maybeSingle()
  if (unread) return failed('status', unread)
  // The database takes the same step again and would write to the whole school a second time.
  if (row?.status !== v.status) {
    // The school hears of an open registration once: not before anybody can use it, and not when it is over.
    if (row?.status === 'announced' && v.status === 'registration_open') {
      if (isAhead(row.registration_opens_at)) return outdated('hackathons.builder.openNowLater')
      if (!isAhead(row.registration_closes_at ?? row.starts_at))
        return outdated('hackathons.builder.errRegistrationPast')
    }
    const { error } = await supabase.rpc('set_hackathon_status', {
      p_hackathon_id: v.hackathonId,
      p_status: v.status,
    })
    if (error) return failed('status', error)
    after(flushTelegram)
  }
  refresh()
  return { ok: true, data: { status: v.status } }
}

// Teams ------------------------------------------------------------------------------------------------------

export async function registerTeam(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.registerSchema, input)
  if (stop) return stop
  const [{ data: place }, { data: hackathon }, { count: size }] = await Promise.all([
    supabase.from('hackathon_teams').select('hackathon_id').eq('team_id', v.teamId).maybeSingle(),
    supabase.from('hackathons').select('school_id').eq('id', v.hackathonId).maybeSingle(),
    supabase.from('team_members').select('user_id', { count: 'exact', head: true }).eq('team_id', v.teamId),
  ])
  // The first tap went through, and it was counted.
  if (place?.hackathon_id === v.hackathonId) {
    refresh()
    return DONE
  }
  // Other schools read the announcement of a public hackathon (P4 §6). The database would take their team, and the
  // organisers could not see who is in it.
  if (hackathon && hackathon.school_id !== viewer.schoolId) return refuse('errors.hackathon_not_open_to_team')
  const { error } = await supabase.rpc('register_hackathon_team', {
    p_hackathon_id: v.hackathonId,
    p_team_id: v.teamId,
  })
  if (error) return failed('register', error)
  await track('hackathon_action', { action: 'team_registered', team_size: size ?? 1 }, person(viewer))
  after(flushTelegram)
  refresh()
  return DONE
}

/** «Отменить регистрацию»: the lead, while the registration is open. A trigger clears `teams.hackathon_id`. */
export async function unregisterTeam(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.registerSchema, input)
  if (stop) return stop
  const { data, error } = await supabase
    .from('hackathon_teams')
    .delete()
    .eq('hackathon_id', v.hackathonId)
    .eq('team_id', v.teamId)
    .select('team_id')
  if (error) return failed('unregister', error)
  if (data.length === 0) {
    const { data: still, error: unread } = await supabase
      .from('hackathon_teams')
      .select('hackathons!hackathon_teams_hackathon_id_fkey(status)')
      .eq('hackathon_id', v.hackathonId)
      .eq('team_id', v.teamId)
      .maybeSingle()
    if (unread) return failed('unregister', unread)
    if (still)
      return outdated(
        still.hackathons.status === 'registration_open' ? 'errors.forbidden' : 'errors.registration_closed',
      )
  }
  refresh()
  return DONE
}

// Final materials --------------------------------------------------------------------------------------------

type Place = { hackathonId: string; teamId: string }
type NewWork = Database['public']['Tables']['works']['Insert']
const EDITABLE: readonly WorkStatus[] = ['draft', 'needs_revision']

/** What the team has handed in; the table itself tells nobody (N5). `work_id` is null once that work is deleted. */
async function handedIn(supabase: Client, { hackathonId, teamId }: Place) {
  const { data, error } = await supabase.rpc('hackathon_submissions', { p_hackathon_id: hackathonId })
  const found: { work_id: string | null } | undefined = data?.find((row) => row.team_id === teamId)
  return { found, error }
}

/** The place of the team in the hackathon, with what both steps have to know about the two. */
async function placeOf(supabase: Client, { hackathonId, teamId }: Place) {
  const [{ data, error }, sent] = await Promise.all([
    supabase
      .from('hackathon_teams')
      .select(
        `hackathons!hackathon_teams_hackathon_id_fkey(title, status, submission_deadline, ends_at),
        teams(name, owner_id, team_members(user_id, is_lead))`,
      )
      .eq('hackathon_id', hackathonId)
      .eq('team_id', teamId)
      .maybeSingle(),
    handedIn(supabase, { hackathonId, teamId }),
  ])
  return { data: data && { ...data, handedIn: sent.found }, error: error ?? sent.error }
}

/** One work per team and hackathon: with two of them, everybody uses the first. */
const materialsOf = (supabase: Client, { hackathonId, teamId }: Place) =>
  supabase
    .from('works')
    .select('id')
    .eq('team_id', teamId)
    .eq('hackathon_id', hackathonId)
    .order('created_at')
    .order('id')
    .limit(1)
    .maybeSingle()

/** «Загрузить материалы»: the draft that the whole team fills, made by whoever opens it first. */
export async function ensureMaterialsWork(input: unknown): Promise<ActionResult<{ workId: string; form: WorkForm }>> {
  const { stop, v, viewer, supabase } = await open(S.materialsSchema, input)
  if (stop) return stop
  const { data: place, error } = await placeOf(supabase, v)
  if (error) return failed('materials', error)
  if (!place?.teams) return outdated('errors.team_not_registered')
  if (!place.teams.team_members.some((member) => member.user_id === viewer.id)) return outdated('errors.forbidden')
  if (place.handedIn || !takesMaterials(place.hackathons)) return outdated('errors.submission_closed')

  const { data: old, error: unread } = await materialsOf(supabase, v)
  if (unread) return failed('materials.find', unread)
  let workId = old?.id
  if (!workId) {
    const { data: mine } = await supabase
      .from('profile_private')
      .select('author_display_default')
      .eq('user_id', viewer.id)
      .maybeSingle()
    const row: Partial<NewWork> = {
      type: 'project',
      // Without the team: next to a pseudonym its name would tell the school who is behind it (N5).
      title: place.hackathons.title,
      team_id: v.teamId,
      hackathon_id: v.hackathonId,
      visibility: 'school',
      // Left out, the trigger would take the student's default, and a work with a team is never anonymous (docs/01 §7.7).
      author_display: mine?.author_display_default === 'name' ? 'name' : 'pseudonym',
    }
    const { data: made, error: refused } = await supabase
      .from('works')
      .insert(row as NewWork)
      .select('id')
      .single()
    if (refused) return failed('materials.create', refused)
    // Two members at once: the later draft goes again, before anybody has put a file into it.
    const { data: first } = await materialsOf(supabase, v)
    if (first && first.id !== made.id) await supabase.from('works').delete().eq('id', made.id)
    workId = first?.id ?? made.id
  }
  const form = await getWorkForm(viewer, { id: workId }, (await getLocale()) as Locale)
  return form ? { ok: true, data: { workId, form } } : outdated('errors.work_not_found')
}

/**
 * «Отправить финальные материалы»: the lead, once. Two calls, `submit_work` (it locks the work and shows it to the staff)
 * and `submit_hackathon_materials`; when the second one fails, the work goes back to what the team can edit.
 */
export async function submitFinalMaterials(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.submitMaterialsSchema, input)
  return stop ?? handIn(supabase, viewer, v)
}

async function handIn(
  supabase: Client,
  viewer: Viewer,
  v: z.output<typeof S.submitMaterialsSchema>,
  again = false,
): Promise<ActionResult> {
  const { data: place, error } = await placeOf(supabase, v)
  if (error) return failed('final', error)
  if (!place?.teams) return outdated('errors.team_not_registered')
  const { owner_id, team_members: members } = place.teams
  if (owner_id !== viewer.id && !members.some((m) => m.user_id === viewer.id && m.is_lead))
    return outdated('errors.forbidden')
  if (place.handedIn) {
    // The first tap went through and its answer got lost: it is done, and it was counted.
    if (place.handedIn.work_id !== v.workId) return outdated('errors.submission_closed')
    refresh()
    return DONE
  }
  if (!takesMaterials(place.hackathons)) return outdated('errors.submission_closed')

  const { data: work, error: unread } = await supabase
    .from('works')
    .select(
      'author_id, status, updated_at, body, links, visibility, author_display, public_author_label, work_files(id)',
    )
    .eq('id', v.workId)
    .eq('team_id', v.teamId)
    .eq('hackathon_id', v.hackathonId)
    .maybeSingle()
  if (unread) return failed('final.read', unread)
  if (!work) return outdated('errors.work_must_belong_to_team')
  const submits = EDITABLE.includes(work.status)
  // A teammate has changed it: the lead sends only what the sheet has shown
  if (submits && work.updated_at !== v.version) return outdated(DRAFT_CHANGED)
  // The sheet asks the same; the database would take 50 characters, because it counts the summary too.
  const [wrong] = Object.entries(
    checkMaterials({
      description: work.body ?? '',
      files: work.work_files.length,
      links: readWorkLinks(work.links),
      ...signedOf(work),
      isAuthor: work.author_id === viewer.id,
      noSurnameConfirmed: v.noSurnameConfirmed,
    }),
  )
  if (wrong) return refuse(wrong[1].key, wrong[0], wrong[1].values)

  // Sent for review on its own page already: then it only has to be handed in.
  if (submits) {
    const { error: refused } = await supabase.rpc('submit_work', { p_work_id: v.workId })
    if (refused?.message === 'forbidden' && !again) {
      // Somebody else was a moment faster? Read again, the materials are in already, or only have to be handed in.
      const { data: now } = await supabase.from('works').select('status').eq('id', v.workId).maybeSingle()
      if (now && !EDITABLE.includes(now.status)) return handIn(supabase, viewer, v, true)
    }
    if (refused) return failed('final.submit', refused)
  }
  const { error: refused } = await supabase.rpc('submit_hackathon_materials', {
    p_hackathon_id: v.hackathonId,
    p_team_id: v.teamId,
    p_work_id: v.workId,
  })
  if (refused) {
    const { error: kept } = submits ? await supabase.rpc('withdraw_work', { p_work_id: v.workId }) : { error: null }
    // «not_withdrawable»: the materials are in after all, and only the answer got lost.
    const arrived = kept?.message === 'not_withdrawable' && (await handedIn(supabase, v)).found?.work_id === v.workId
    if (kept && !arrived) failed('final.withdraw', kept)
    if (!arrived) return failed('final.attach', refused)
  }
  await track('hackathon_action', { action: 'final_submitted', team_size: members.length }, person(viewer))
  after(flushTelegram)
  refresh()
  return DONE
}

// The results (P7-S4) ----------------------------------------------------------------------------------------

/**
 * «Завершить и выдать грамоты»: places 1–3, a certificate for everybody in a team with final materials and an award for the
 * placed ones, in one transaction. The same places once more change nothing.
 */
export async function finishHackathon(input: unknown): Promise<ActionResult<FinishedHackathon>> {
  const { stop, v, viewer, supabase } = await open(finishSchema, input)
  if (stop) return stop
  if (!viewer.isStaff && !viewer.isAdmin) return refuse('errors.forbidden')
  const { data, error } = await supabase.rpc('finish_hackathon', {
    p_hackathon_id: v.hackathonId,
    p_places: v.places,
  })
  if (error) {
    const { data: now, error: unread } = await supabase
      .from('hackathons')
      .select('status')
      .eq('id', v.hackathonId)
      .maybeSingle()
    // Also when it exists where this person may not look
    if (!now && !unread) return outdated('errors.hackathon_not_found')
    // Somebody has published other places.
    if (error.message === 'invalid_transition' && now?.status === 'finished')
      return outdated('hackathons.results.final')
    // One of these teams has no final materials: the list on the screen is an old one.
    if (error.message === 'invalid_input') refresh()
    return failed('finish', error)
  }

  const { issued, certificates: total } = data as { issued: number; certificates: number }
  const given = await certificatesOf(supabase, v.hackathonId)
  await Promise.all(given.kinds.slice(0, issued).map((kind) => track('certificate_issued', { kind }, person(viewer))))
  after(flushTelegram)
  refresh()
  return { ok: true, data: { issued, total, leftOut: given.leftOut } }
}

/** The kinds of its certificates, newest first, and how many members of teams with final materials have none (G1) */
async function certificatesOf(supabase: Client, hackathonId: string) {
  const [certificates, handedIn, teams] = await Promise.all([
    supabase
      .from('certificates')
      .select('kind, recipient_id')
      .eq('hackathon_id', hackathonId)
      .order('issued_at', { ascending: false }),
    supabase.rpc('hackathon_submissions', { p_hackathon_id: hackathonId }),
    supabase.from('hackathon_teams').select('team_id, teams(team_members(user_id))').eq('hackathon_id', hackathonId),
  ])
  const error = certificates.error ?? handedIn.error ?? teams.error
  if (error) {
    // The certificates are issued: what is only said about them does not turn that into an error.
    console.error({ scope: 'hackathons.finish.count', code: error.code })
    return { kinds: [], leftOut: 0 }
  }
  const holders = new Set(certificates.data!.map(({ recipient_id }) => recipient_id))
  const finalists = new Set(handedIn.data!.map(({ team_id }) => team_id))
  const members = teams.data!.flatMap((row) => (finalists.has(row.team_id) ? (row.teams?.team_members ?? []) : []))
  return {
    kinds: certificates.data!.map(({ kind }) => kind),
    leftOut: members.filter(({ user_id }) => !holders.has(user_id)).length,
  }
}
