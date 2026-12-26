'use server'
// What a student does with a project or a research (P4 §5.5). The database decides every time: RLS and the RPCs check the
// rules again, and a write that comes back without a row was refused by RLS. Saving a draft and everything around its files
// re-renders nothing: the builder is open, and somebody is typing in it.
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { z } from 'zod'
import { bucket } from '@/features/analytics/buckets'
import { track } from '@/features/analytics/track'
import { takesMaterials } from '@/features/hackathons/state'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { requireViewer, type Viewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult, type AppError } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { changedFields } from './draft-copy'
import { DRAFT_COLUMNS, draftOf } from './draft-row'
import type { SavedDraft } from './draft-saver'
import { formError } from './field-errors'
import { extFromMime, neutralFileName, sanitizeFileName } from './files'
import { readWorkLinks } from './links'
import * as S from './schemas'
import { signFile, WORK_BUCKET, type StoredFile } from './sign'
import { deriveSummary } from './summary'
import { tidyLine } from './text'
import type { WorkStatus } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type Columns = Database['public']['Tables']['works']['Update']
type NewWork = Database['public']['Tables']['works']['Insert']
type Refused = { ok: false; error: AppError }

const refuse = (key: string, field?: string): Refused => ({ ok: false, error: { key, field } })
const failed = (scope: string, error: { code: string; message: string }): Refused => {
  console.error({ scope: `works.${scope}`, code: error.code })
  // The length and format checks of the columns (docs/03 §3.8 has no copy of its own for them)
  return error.code === '23514' ? refuse('errors.invalid_input') : { ok: false, error: dbError(error) }
}
/** The page was older than the database: it is read again under the message. */
const outdated = (key: string) => {
  refresh()
  return refuse(key)
}
const DONE: ActionResult = { ok: true, data: undefined }

async function open<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { stop: { ok: false as const, error: formError(parsed.error) } }
  const viewer = await requireViewer()
  return { v: parsed.data, viewer, supabase: await createClient() }
}
const person = (v: Viewer) => ({ userId: v.id, role: v.role, schoolId: v.schoolId, grade: v.grade, locale: v.locale })
const EDITABLE: readonly WorkStatus[] = ['draft', 'needs_revision']

// The draft --------------------------------------------------------------------------------------------------

type Draft = z.output<typeof S.workDraftSchema>
/** Only what the form has sent: a field that is missing here keeps what it has, whoever wrote it. */
function columnsOf(v: Draft): Columns {
  const columns: Columns = {
    type: v.type,
    title: v.title,
    body: v.description === undefined ? undefined : v.description || null,
    // Cards and the search read it; there is no field for it
    summary: v.description === undefined ? undefined : deriveSummary(v.description) || null,
    subject: v.subject === undefined ? undefined : v.subject || null,
    tags: v.tags,
    links: v.links && readWorkLinks(v.links),
    visibility: v.visibility,
    author_display: v.authorDisplay,
    team_id: v.teamId,
  }
  return Object.fromEntries(Object.entries(columns).filter(([, value]) => value !== undefined))
}

/** Titles of saves of a new work whose answer has not come; any of them may have reached the database. */
const Lost = z.object({ lostTitles: z.array(z.string()).max(20).optional() })
const LOST_FOR = 10 * 60_000

/**
 * The draft that an earlier attempt has made while its answer was lost: mine, a few minutes old, still without files, under
 * one of the titles which that browser has sent. `works.id` cannot be chosen by the client, so this is how a second attempt
 * finds the first one instead of making a second draft.
 *
 * The student may have gone on with it since, on a laptop or from the list of their works. Nothing old may be written over
 * that: `isSaved` says that all of this save is there already, and otherwise it has to be untouched since it was made. Two
 * drafts are better than a text that is gone.
 */
async function lostDraft(supabase: Client, viewer: Viewer, v: Draft, titles: string[]) {
  if (titles.length === 0) return null
  const { data } = await supabase
    .from('works')
    .select(`id, created_at, hackathon_id, team_id, ${DRAFT_COLUMNS}, work_files(id)`)
    .eq('author_id', viewer.id)
    .eq('status', 'draft')
    .gte('created_at', new Date(Date.now() - LOST_FOR).toISOString())
    .order('created_at', { ascending: false })
    .limit(20)
  const found = (data ?? []).filter(
    // Compared here: a quote in a title would end the list of an `in` filter
    (work) =>
      titles.includes(work.title) && work.work_files.length === 0 && work.hackathon_id === (v.hackathonId ?? null),
  )
  const isSaved = (work: (typeof found)[number]) => {
    const after = { ...work, ...columnsOf(v) }
    return after.team_id === work.team_id && changedFields([draftOf(work)], draftOf(after)).length === 0
  }
  const work = found.find(isSaved) ?? found.find((work) => work.updated_at === work.created_at)
  return work ? { id: work.id, version: work.updated_at, isSaved: isSaved(work) } : null
}

/**
 * Autosave of the builder and the editor. `version` is `updated_at` of the row, which grows with every change. A save that
 * was written on an older one than the row has now writes nothing: teammates and other devices may have the same draft open
 * (P4-S15), and the browser puts both together before it saves again.
 */
export async function saveWorkDraft(input: unknown): Promise<ActionResult<SavedDraft>> {
  const { stop, v, viewer, supabase } = await open(S.workDraftSchema, input)
  if (stop) return stop
  const columns = columnsOf(v)
  if (v.teamId && v.authorDisplay === 'anonymous') return refuse('projects.builder.teamNoAnonymous', 'authorDisplay')

  /** Only on the version that this save has been written on */
  const write = (id: string, version: string) => {
    let update = supabase.from('works').update(columns).eq('id', id).eq('updated_at', version)
    // A work with a team is never anonymous (docs/01 §7.7): the people in it are known to each other
    if (v.authorDisplay === 'anonymous') update = update.is('team_id', null)
    if (v.teamId && !v.authorDisplay) update = update.neq('author_display', 'anonymous')
    return update.select('id, updated_at')
  }

  const { id } = v
  if (!id) {
    const titles = Lost.safeParse(input).data?.lostTitles?.map(tidyLine) ?? []
    const lost = await lostDraft(supabase, viewer, v, titles)
    if (lost?.isSaved) return { ok: true, data: { id: lost.id, version: lost.version } }
    if (lost) {
      const { data, error } = await write(lost.id, lost.version)
      if (error) return failed('save', error)
      if (data[0]) return { ok: true, data: { id: data[0].id, version: data[0].updated_at } }
    }
    // The author, the school and a signature that is missing come from the trigger.
    const row: Partial<NewWork> = { ...columns, hackathon_id: v.hackathonId }
    // The default of this student may be «Анонимно»
    if (v.teamId) row.author_display ??= 'pseudonym'
    const { data, error } = await supabase
      .from('works')
      .insert(row as NewWork)
      .select('id, updated_at')
      .single()
    return error ? failed('create', error) : { ok: true, data: { id: data.id, version: data.updated_at } }
  }

  // Without a column the browser only asks whether there is a newer version
  const asks = Object.keys(columns).length === 0
  if (!asks) {
    const { data, error } = await write(id, v.version!) // the schema wants it with every id
    if (error) return failed('save', error)
    const saved = data[0]
    if (saved) return { ok: true, data: { id: saved.id, version: saved.updated_at } }
  }

  const { data: row, error } = await supabase
    .from('works')
    .select(`status, team_id, ${DRAFT_COLUMNS}`)
    .eq('id', id)
    .maybeSingle()
  if (error) return failed('save.read', error)
  if (row && EDITABLE.includes(row.status)) {
    const now = { id, version: row.updated_at }
    if (v.version !== row.updated_at) return { ok: true, data: { ...now, newer: draftOf(row) } }
    if (asks) return { ok: true, data: now }
    if (v.authorDisplay === 'anonymous' && row.team_id)
      return refuse('projects.builder.teamNoAnonymous', 'authorDisplay')
    if (v.teamId && row.author_display === 'anonymous') return refuse('projects.builder.anonymousNoTeam', 'teamId')
  }
  return refuse('errors.forbidden')
}

// Files ------------------------------------------------------------------------------------------------------

/** Takes objects out of Storage. What it cannot take is for the nightly clean-up (P7): no row names it any more. */
async function removeObjects(supabase: Client, paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true
  const { error } = await supabase.storage.from(WORK_BUCKET).remove(paths)
  if (error) console.error({ scope: 'works.objects', code: error.name })
  return !error
}

/** The row of an object that the browser has put into Storage. After a refusal the browser takes the object away again. */
export async function attachWorkFile(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { stop, v, supabase } = await open(S.attachFileSchema, input)
  if (stop) return stop
  const { data, error } = await supabase
    .from('work_files')
    .insert({
      work_id: v.workId,
      storage_path: v.storagePath,
      file_name: v.fileName,
      mime_type: v.mimeType,
      size_bytes: v.sizeBytes,
      sort_order: v.sortOrder,
    })
    .select('id')
    .single()
  if (!error) return { ok: true, data }
  // Whatever it says: an earlier attempt may have written this row, and with 20 files the trigger counts before it looks
  const { data: row } = await supabase.from('work_files').select('id').eq('storage_path', v.storagePath).maybeSingle()
  return row ? { ok: true, data: row } : failed('attach', error)
}

/** The extension always stays that of the stored type. */
export async function renameWorkFile(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.renameFileSchema, input)
  if (stop) return stop
  const file = await supabase.from('work_files').select('mime_type').eq('id', v.fileId).maybeSingle()
  if (file.error) return failed('rename.read', file.error)
  if (!file.data) return refuse('errors.forbidden')
  const { data, error } = await supabase
    .from('work_files')
    .update({ file_name: sanitizeFileName(v.fileName, extFromMime(file.data.mime_type) ?? undefined) })
    .eq('id', v.fileId)
    .select('id')
  if (error) return failed('rename', error)
  return data.length > 0 ? DONE : refuse('errors.forbidden')
}

/** `orderedIds` are all files of the work, from the first to the last. */
export async function reorderWorkFiles(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.reorderFilesSchema, input)
  if (stop) return stop
  const files = await supabase.from('work_files').select('id, sort_order').eq('work_id', v.workId)
  if (files.error) return failed('reorder.read', files.error)
  if (files.data.length === 0) return refuse('errors.forbidden') // not a work this person can see
  const place = new Map(files.data.map((file) => [file.id, file.sort_order]))
  // A teammate has added or removed one meanwhile
  if (place.size !== v.orderedIds.length || v.orderedIds.some((id) => !place.has(id)))
    return refuse('projects.files.changed')

  const moved = v.orderedIds
    .map((id, i) => ({ id, sort_order: i + 1 }))
    .filter(({ id, sort_order }) => place.get(id) !== sort_order)
  const answers = await Promise.all(
    moved.map(({ id, sort_order }) => supabase.from('work_files').update({ sort_order }).eq('id', id).select('id')),
  )
  for (const { data, error } of answers) {
    if (error) return failed('reorder', error)
    if (data.length === 0) return refuse('errors.forbidden')
  }
  return DONE
}

export async function removeWorkFile(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.fileIdSchema, input)
  if (stop) return stop
  const { data, error } = await supabase.from('work_files').delete().eq('id', v.fileId).select('storage_path')
  if (error) return failed('remove', error)
  const file = data[0]
  if (!file) {
    const still = await supabase.from('work_files').select('id').eq('id', v.fileId).maybeSingle()
    if (still.error) return failed('remove', still.error)
    // No row: the first tap went through.
    return still.data ? refuse('errors.forbidden') : DONE
  }
  await removeObjects(supabase, [file.storage_path])
  return DONE
}

/** The cover is an object of its own. The old one goes; null takes the cover away. */
export async function setWorkCover(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.coverSchema, input)
  if (stop) return stop
  const work = await supabase
    .from('works')
    .select('cover_path, work_files(storage_path)')
    .eq('id', v.workId)
    .maybeSingle()
  if (work.error) return failed('cover.read', work.error)
  const { data, error } = await supabase
    .from('works')
    .update({ cover_path: v.coverPath })
    .eq('id', v.workId)
    .select('id')
  if (error) return failed('cover', error)
  if (data.length === 0) return refuse('errors.forbidden')

  const old = work.data?.cover_path
  // An object that is a file of the work too stays with the file.
  if (old && old !== v.coverPath && !work.data!.work_files.some((file) => file.storage_path === old))
    await removeObjects(supabase, [old])
  return DONE
}

/** Not there and not for this person are the same answer. */
const NO_FILE = refuse('errors.fileUnavailable')

/** `work`: what `get_work` or `showcase_work` has answered. They decide who may read it, and who reads the names (N5). */
async function linkTo(
  supabase: Client,
  work: unknown,
  { fileId, download }: { fileId: string; download: boolean },
): Promise<ActionResult<{ url: string }>> {
  const file = (work as { files: StoredFile[] } | null)?.files.find(({ id }) => id === fileId)
  if (!file) return NO_FILE
  // The extension again: a name that did not come through our form could end in anything
  const name = file.file_name
    ? sanitizeFileName(file.file_name, extFromMime(file.mime_type) ?? undefined)
    : neutralFileName(file.position, file.mime_type)
  const url = await signFile(supabase, file.storage_path, download ? name : undefined)
  return url ? { ok: true, data: { url } } : NO_FILE
}

/** To look at, or with `download` to save: a link for ten minutes. */
export async function getWorkFileUrl(input: unknown): Promise<ActionResult<{ url: string }>> {
  const { stop, v, supabase } = await open(S.workFileUrlSchema, input)
  if (stop) return stop
  const { data, error } = await supabase.rpc('get_work', { p_work_id: v.workId })
  return error ? failed('url', error) : linkTo(supabase, data, v)
}

/** The same for the showcase, without a session: only what `showcase_work` shows to everybody. */
export async function getPublicWorkFileUrl(input: unknown): Promise<ActionResult<{ url: string }>> {
  const parsed = S.workFileUrlSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: formError(parsed.error) }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('showcase_work', { p_work_id: parsed.data.workId })
  return error ? failed('publicUrl', error) : linkTo(supabase, data, parsed.data)
}

// The work ---------------------------------------------------------------------------------------------------

/** The field behind a refusal of `submit_work` */
const FIELD_OF: Record<string, string> = {
  description_too_short: 'description',
  file_or_link_required: 'files',
  reviewer_invalid: 'reviewerId',
}

/**
 * «Отправить на проверку», for the author and the team. A mistake comes with its field, and all others are in `more`.
 * `firstSubmit`: the first one of this student ever, which is celebrated.
 */
export async function submitWork(input: unknown): Promise<ActionResult<{ firstSubmit: boolean }>> {
  const { stop, v, viewer, supabase } = await open(S.submitWorkSchema, input)
  if (stop) return stop
  const [{ data: work, error }, others] = await Promise.all([
    supabase
      .from('works')
      .select(
        `author_id, type, title, body, subject, tags, links, status, visibility, author_display, public_author_label,
        hackathon_id, revision_count, submitted_at, updated_at, work_files(id)`,
      )
      .eq('id', v.workId)
      .maybeSingle(),
    // A student sees the own works and those of the teams
    supabase.from('works').select('author_id').neq('id', v.workId).not('submitted_at', 'is', null),
  ])
  if (error) return failed('submit.read', error)
  // Teachers read works that were sent; only students have works.
  if (!work || viewer.role !== 'student') return refuse('errors.forbidden')
  // The own works stay with somebody whom the school does not confirm any more, but its teachers are not asked (docs/01 §4)
  if (!viewer.isStudentMember) return refuse('errors.not_a_verified_student')
  // No work says who has sent it. Next to my own one only mine count: the team may have sent others without me.
  const mine = work.author_id === viewer.id
  const first = others.data?.every((sent) => mine && sent.author_id !== viewer.id) ?? false
  if (work.status === 'submitted') {
    // The first tap went through and was counted, or a teammate was faster.
    refresh()
    return { ok: true, data: { firstSubmit: first } }
  }
  if (!EDITABLE.includes(work.status)) return outdated('errors.invalid_transition')
  // A teammate has changed it: nobody sends what they have not seen
  if (work.updated_at !== v.version) return outdated(S.DRAFT_CHANGED)

  const files = work.work_files.length
  const missing = S.checkWorkReady({
    title: work.title,
    description: work.body ?? '',
    subject: work.subject ?? '',
    tags: work.tags,
    links: readWorkLinks(work.links),
    files,
    ...S.signedOf(work),
    isAuthor: mine,
    noSurnameConfirmed: v.noSurnameConfirmed,
  })
  // Nobody is asked for the subject of final materials.
  if (work.hackathon_id) delete missing.subject
  const [wrong, ...more] = Object.entries(missing).map(([field, mistake]) => ({ ...mistake!, field }))
  if (wrong) return { ok: false, error: { ...wrong, ...(more.length > 0 && { more }) } }

  const { error: refused } = await supabase.rpc('submit_work', { p_work_id: v.workId, p_reviewer_id: v.reviewerId })
  if (refused) {
    const { error: words } = failed('submit', refused)
    // Editable a moment ago: somebody of the team has sent it meanwhile
    if (words.key === 'errors.forbidden') return outdated('errors.invalid_transition')
    return { ok: false, error: { ...words, field: FIELD_OF[refused.message] } }
  }
  await track(
    'work_submitted',
    {
      type: work.type,
      round: work.revision_count + (work.status === 'needs_revision' ? 2 : 1),
      files_bucket: bucket(files, [0, 1, 2, 6]),
      visibility: work.visibility,
      author_display: work.author_display,
    },
    person(viewer),
  )
  after(flushTelegram)
  refresh()
  return { ok: true, data: { firstSubmit: first && work.submitted_at === null } }
}

/** Back to a draft, until a teacher has decided. Nobody is told. */
export async function withdrawWork(input: unknown): Promise<ActionResult> {
  const { stop, v, supabase } = await open(S.workIdSchema, input)
  if (stop) return stop
  const { error } = await supabase.rpc('withdraw_work', { p_work_id: v.workId })
  if (error?.message === 'not_withdrawable') {
    refresh()
    const { data: work } = await supabase.from('works').select('status').eq('id', v.workId).maybeSingle()
    // The first tap went through.
    if (work?.status === 'draft') return DONE
    // No teacher has decided: these are the final materials of a hackathon (G5)
    if (work?.status === 'submitted') return refuse('projects.lockedFinal')
  }
  if (error) return failed('withdraw', error)
  refresh()
  return DONE
}

/** Who sees the work, and for the author how it is signed. In every status. */
export async function setWorkPrivacy(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.workPrivacySchema, input)
  if (stop) return stop
  const { data: work, error: unread } = await supabase
    .from('works')
    .select('author_id, visibility, author_display, public_author_label, team_id, work_files(id)')
    .eq('id', v.workId)
    .maybeSingle()
  if (unread) return failed('privacy.read', unread)
  if (!work) return refuse('errors.forbidden')
  if (v.authorDisplay && work.author_id !== viewer.id)
    return refuse('errors.only_author_changes_signature', 'authorDisplay')
  // `set_work_visibility` does not look at the team.
  if (v.authorDisplay === 'anonymous' && work.team_id)
    return refuse('projects.builder.teamNoAnonymous', 'authorDisplay')
  // Until now nobody was asked: whoever could open the page read the name there anyway (N5). A name that was hidden before
  // was asked about then, so it does not matter that the row cannot say who may read the one it gets now.
  const saved = S.signedOf(work)
  const next = {
    ...saved,
    visibility: v.visibility ?? saved.visibility,
    authorDisplay: v.authorDisplay ?? saved.authorDisplay,
  }
  if (S.hidesName(next) && !S.hidesName(saved) && work.work_files.length > 0 && !v.noSurnameConfirmed)
    return refuse(S.surnameError(work.author_id === viewer.id), 'noSurname')

  const { error } = await supabase.rpc('set_work_visibility', {
    p_work_id: v.workId,
    p_visibility: v.visibility,
    p_author_display: v.authorDisplay,
  })
  if (error) return failed('privacy', error)
  refresh()
  return DONE
}

/**
 * Only the author, only a draft, and not what a team collects for a hackathon that is running (P4-S15): its author is just
 * whoever has opened the sheet first. The cover goes first: whoever may not write is refused there and loses nothing. The
 * row goes last, because Storage asks the work who may take its objects away: without it they would stay for ever. Whatever
 * fails on the way leaves a draft that can be edited or deleted.
 */
export async function deleteDraft(input: unknown): Promise<ActionResult> {
  const { stop, v, viewer, supabase } = await open(S.workIdSchema, input)
  if (stop) return stop
  const { data: work, error } = await supabase
    .from('works')
    .select(
      `author_id, status, hackathon_id, teams!works_team_id_fkey(hackathon_teams(hackathon_id)),
      hackathons!works_hackathon_id_fkey(status, submission_deadline, ends_at)`,
    )
    .eq('id', v.workId)
    .maybeSingle()
  if (error) return failed('delete.read', error)
  // No row: the first tap went through.
  if (work) {
    if (work.author_id !== viewer.id) return refuse('errors.forbidden')
    if (work.status !== 'draft') return outdated('errors.invalid_transition')
    const { hackathons: hackathon, teams: team } = work
    if (hackathon && team?.hackathon_teams?.hackathon_id === work.hackathon_id && takesMaterials(hackathon))
      return outdated('errors.forbidden')
    // The folder and not the rows: it also holds what an attempt before has left behind
    const { data: folder } = await supabase.storage.from(WORK_BUCKET).list(v.workId, { limit: 1000 })
    if (!folder) return refuse('errors.generic')

    const cover = await supabase.from('works').update({ cover_path: null }).eq('id', v.workId).select('id')
    if (cover.error) return failed('delete.cover', cover.error)
    if (cover.data.length === 0) return outdated('errors.forbidden')
    const files = await supabase.from('work_files').delete().eq('work_id', v.workId)
    if (files.error) return failed('delete.files', files.error)
    const objects = folder.map(({ name }) => `${v.workId}/${name}`)
    if (!(await removeObjects(supabase, objects))) return refuse('errors.generic')

    const gone = await supabase.from('works').delete().eq('id', v.workId).eq('status', 'draft').select('id')
    if (gone.error) return failed('delete', gone.error)
    if (gone.data.length === 0) return outdated('errors.invalid_transition')
  }
  // The way back leads neither to its page nor to a list that still has it
  refresh()
  redirect('/projects?seg=works&chip=mine', 'replace')
}
