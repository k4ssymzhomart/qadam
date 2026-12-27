// Reads for the screens of projects and research (P4 §5.3, §6). A work of somebody else comes only from the functions that
// mask its author (`school_works`, `get_work`, `showcase_*`); the table is read for my own works and those of my teams. No
// storage path and no id of an author leaves the server (N5); dates, sizes and names leave as text in the reader's language.
import 'server-only'
import { getTranslations } from 'next-intl/server'
import { cache } from 'react'
import { isArtName } from '@/config/art'
import { takesMaterials } from '@/features/hackathons/state'
import { isComplete } from '@/features/teams/queries'
import { getCurators } from '@/features/volunteer/queries'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { capitalizeFirst, formatFileSize, formatShortDate, formatShortDateWithYear } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import { DRAFT_COLUMNS, draftOf } from './draft-row'
import { WORKS_PAGE, type ProjectsState } from './feed-state'
import { fileKind, fileTypeLabel } from './files'
import { readWorkLinks } from './links'
import { signedOf, workSubject } from './schemas'
import { signPaths, type StoredFile } from './sign'
import { timelineFromWork } from './status'
import type {
  AuthorCard,
  AuthorDisplay,
  OwnWork,
  WorkCardItem,
  WorkFeedback,
  WorkFileItem,
  WorkForm,
  WorkPage,
  WorkStatus,
  WorkType,
  WorkVisibility,
} from './types'

export type Client = Awaited<ReturnType<typeof createClient>>
type Names = { name_ru: string; name_kk: string | null; name_en: string | null }
/** A school in the answer of a `showcase_*` function */
export type PublicSchool = { ru: string; kk: string | null; en: string | null }
export const schoolName = (school: PublicSchool, locale: Locale) => school[locale] ?? school.ru

/** What PostgREST returns at most in one answer (`max_rows`). */
const LIST = 1000

export const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}
const named = (row: Names, locale: Locale) => row[`name_${locale}`] ?? row.name_ru
const artOf = (preset: string | null) => (preset && isArtName(preset) ? preset : null)

/** A subject of our list in the reader's language, an older free text as it was written */
async function subjectLabels(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'common.subjects' })
  return (subject: string | null) => {
    const key = workSubject(subject)
    return key ? t(key) : capitalizeFirst(subject?.trim() ?? '') || null
  }
}

// Lists ------------------------------------------------------------------------------------------------------

/** What the listing functions return at most in one call */
const CHUNK = 60

/**
 * The first rows of a listing function, at least one more than `wanted` when there is one: that is how a page knows about
 * «Показать ещё». With `fits`, only rows that fit count. A row that slips into the next call meanwhile is not shown twice.
 */
export async function readRows<T extends { id: string }>(
  scope: string,
  wanted: number,
  read: (range: { p_limit: number; p_offset: number }) => PromiseLike<{
    data: T[] | null
    error: { code: string } | null
  }>,
  fits?: (row: T) => boolean,
): Promise<T[]> {
  const size = fits ? CHUNK : Math.min(CHUNK, wanted + 1)
  const rows = new Map<string, T>()
  for (let offset = 0; ; offset += size) {
    const { data, error } = await read({ p_limit: size, p_offset: offset })
    check(scope, error)
    for (const row of data!) if (!fits || fits(row)) rows.set(row.id, row)
    if (data!.length < size || rows.size > wanted) return [...rows.values()]
  }
}

type CardRow = { id: string; type: WorkType; title: string; subject: string | null; cover_path: string | null }
/** The covers of a whole list are signed in one call. */
export async function toWorkCards<T extends CardRow>(
  supabase: Client,
  rows: T[],
  locale: Locale,
  rest: (row: T) => Pick<WorkCardItem, 'href' | 'author' | 'status' | 'meta' | 'updated' | 'wanted'>,
): Promise<WorkCardItem[]> {
  const paths = rows.map((row) => row.cover_path)
  const [subjectOf, covers] = await Promise.all([subjectLabels(locale), signPaths(supabase, paths)])
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    subject: subjectOf(row.subject),
    coverUrl: (row.cover_path && covers.get(row.cover_path)) || null,
    ...rest(row),
  }))
}

/** «Ищут: …» by team: the first open role of the teams of my school that somebody can still join (as `getTeamsFeed`) */
async function wantedRoles(
  supabase: Client,
  viewer: Viewer,
  rows: { team_id?: string | null }[],
): Promise<Map<string, string>> {
  if (!viewer.schoolId || !rows.some((row) => row.team_id)) return new Map()
  const { data, error } = await supabase
    .from('teams')
    .select(
      `id, team_roles(title, slots, filled_count, is_open, sort_order), team_members(user_id),
      hackathon_teams(hackathons!hackathon_teams_hackathon_id_fkey(status, max_team_size))`,
    )
    .eq('school_id', viewer.schoolId)
    .eq('is_recruiting', true)
    .limit(LIST)
  check('works.wanted', error)
  return new Map(
    data!.flatMap((team) => {
      const hackathon = team.hackathon_teams?.hackathons
      const begun = hackathon && hackathon.status !== 'announced' && hackathon.status !== 'registration_open'
      const [role] = team.team_roles
        .filter((one) => one.is_open && one.filled_count < one.slots)
        .toSorted((a, b) => a.sort_order - b.sort_order)
      return role && !begun && !isComplete(team, hackathon) ? [[team.id, role.title] as const] : []
    }),
  )
}

type SchoolRow = CardRow & {
  author_label: string | null
  reviewed_at: string | null
  /** Only for a work signed with the name */
  team_id?: string | null
}

/** Reviewed works of my school, the latest first. An account that the school has not confirmed sees what guests see. */
async function readSchool(
  supabase: Client,
  viewer: Viewer,
  { chip, subject }: ProjectsState,
  wanted: number,
): Promise<SchoolRow[]> {
  const p_type = chip === 'project' || chip === 'research' ? chip : undefined
  const p_query = subject ?? undefined
  return readRows<SchoolRow>(
    'works.school',
    wanted,
    (range) =>
      viewer.isStudentMember || viewer.isStaff
        ? supabase.rpc('school_works', { p_query, p_type, ...range })
        : supabase.rpc('showcase_works', { p_query, p_type, p_school_id: viewer.schoolId ?? undefined, ...range }),
    // The search looks into every text of a work, so each row is checked again.
    subject ? (row) => row.subject === subject : undefined,
  )
}

const MINE = `id, type, title, subject, cover_path, status, author_id, team_id, submitted_at, reviewed_at, updated_at,
  work_files(id), teams!works_team_id_fkey(team_members(user_id))` as const

/**
 * Works of mine and of my teams, drafts included; the one that moved last comes first. Asked here again, because RLS shows
 * the staff every work of the school. Home and the profile ask for them twice in one request.
 */
const readMine = cache(async (viewer: Viewer) => {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('works')
    .select(MINE)
    .order('updated_at', { ascending: false })
    .limit(LIST)
  check('works.mine', error)
  return data!
    .filter(
      (row) => row.author_id === viewer.id || row.teams?.team_members.some(({ user_id }) => user_id === viewer.id),
    )
    .map((row) => {
      const moved = {
        draft: null,
        submitted: row.submitted_at,
        needs_revision: row.reviewed_at,
        reviewed: row.reviewed_at,
      }
      return { ...row, at: moved[row.status] ?? row.updated_at }
    })
    .toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
})
type MineRow = Awaited<ReturnType<typeof readMine>>[number]

async function toMineCards(viewer: Viewer, rows: MineRow[], locale: Locale): Promise<WorkCardItem[]> {
  const supabase = await createClient()
  const [t, wanted] = await Promise.all([
    getTranslations({ locale, namespace: 'projects' }),
    wantedRoles(supabase, viewer, rows),
  ])
  return toWorkCards(supabase, rows, locale, (row) => {
    const updated = formatShortDate(row.at, locale)
    return {
      href: `/projects/${row.id}`,
      author: null,
      status: row.status,
      meta: [...(row.work_files.length > 0 ? [t('filesCount', { n: row.work_files.length })] : []), updated].join(
        ' · ',
      ),
      updated,
      wanted: (row.team_id && wanted.get(row.team_id)) || null,
    }
  })
}

/** Работы: 24 a page, and all pages up to this one */
export async function getWorksFeed(
  viewer: Viewer,
  state: ProjectsState,
  locale: Locale,
): Promise<{ items: WorkCardItem[]; more: boolean }> {
  const count = state.page * WORKS_PAGE
  if (state.chip === 'mine') {
    const mine = (await readMine(viewer)).filter((row) => !state.subject || row.subject === state.subject)
    return { items: await toMineCards(viewer, mine.slice(0, count), locale), more: mine.length > count }
  }

  const supabase = await createClient()
  const rows = await readSchool(supabase, viewer, state, count)
  const shown = rows.slice(0, count)
  const wanted = await wantedRoles(supabase, viewer, shown)
  return {
    items: await toWorkCards(supabase, shown, locale, (row) => ({
      href: `/projects/${row.id}`,
      author: row.author_label,
      status: null,
      meta: row.reviewed_at && formatShortDate(row.reviewed_at, locale),
      wanted: (row.team_id && wanted.get(row.team_id)) || null,
    })),
    more: rows.length > count,
  }
}

/** Home and the profile: the ones that moved last */
export const getMyWorks = async (viewer: Viewer, locale: Locale, limit: number): Promise<WorkCardItem[]> =>
  toMineCards(viewer, (await readMine(viewer)).slice(0, limit), locale)

/** My works that could still look for people (P4-S9): editable, not anonymous and without a team */
export async function getCallWorks(viewer: Viewer): Promise<{ id: string; title: string }[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('works')
    .select('id, title')
    .eq('author_id', viewer.id)
    .in('status', ['draft', 'needs_revision'])
    .neq('author_display', 'anonymous')
    .is('team_id', null)
    .order('updated_at', { ascending: false })
    .limit(LIST)
  check('works.call', error)
  return data!
}

export type WorkSteps = {
  /** A work that a teacher has returned, mine or of my team */
  needsRevision: { id: string } | null
  /** A draft that I have started myself */
  draft: { id: string } | null
  /** How many works of mine and of my teams a teacher has accepted */
  reviewed: number
}
/** The pill of Home (docs/01 §4.2.1, rules 5 and 6) and the count in the profile */
export async function getWorkSteps(viewer: Viewer): Promise<WorkSteps> {
  const rows = await readMine(viewer)
  const idOf = (row: MineRow | undefined) => (row ? { id: row.id } : null)
  return {
    needsRevision: idOf(rows.find((row) => row.status === 'needs_revision')),
    draft: idOf(rows.find((row) => row.status === 'draft' && row.author_id === viewer.id)),
    reviewed: rows.filter((row) => row.status === 'reviewed').length,
  }
}

// One work ---------------------------------------------------------------------------------------------------

/** What `get_work` and `showcase_work` have in common */
export type StoredWork = {
  id: string
  type: WorkType
  title: string
  summary: string | null
  body: string | null
  subject: string | null
  tags: string[]
  links: unknown
  cover_path: string | null
  /** As this viewer may read it; null for an anonymous work */
  author_label: string | null
  reviewed_at: string | null
  defended: boolean
  files: StoredFile[]
}

/** Written out one by one, so that no path slips through. */
export async function readContent(supabase: Client, work: StoredWork, locale: Locale) {
  const isImage = (file: StoredFile) => fileKind(file.mime_type) === 'image'
  const pictures = [work.cover_path, ...work.files.filter(isImage).map((file) => file.storage_path)]
  const [t, subjectOf, signed] = await Promise.all([
    getTranslations({ locale, namespace: 'projects' }),
    subjectLabels(locale),
    signPaths(supabase, pictures),
  ])
  return {
    id: work.id,
    type: work.type,
    title: work.title,
    description: work.body ?? work.summary ?? '',
    subject: subjectOf(work.subject),
    tags: work.tags,
    links: readWorkLinks(work.links),
    files: work.files.map((file): WorkFileItem => ({
      id: file.id,
      position: file.position,
      name: file.file_name ?? t('files.neutral', { n: file.position, type: fileTypeLabel(file.mime_type) }),
      kind: fileKind(file.mime_type),
      sizeLabel: formatFileSize(file.size_bytes, locale),
      thumbUrl: (isImage(file) && signed.get(file.storage_path)) || null,
    })),
    coverUrl: (work.cover_path && signed.get(work.cover_path)) || null,
    author: work.author_label,
    defended: work.defended,
    reviewedOn: work.reviewed_at && formatShortDateWithYear(work.reviewed_at, locale),
  }
}

type Review = {
  decision: WorkFeedback['decision']
  grade: number | null
  comment: string | null
  defended_at: string | null
  created_at: string
  reviewer: string | null
}
type MaskedWork = StoredWork & {
  status: WorkStatus
  visibility: WorkVisibility
  author_display: AuthorDisplay
  author_id: string | null
  /** As `author_id`: the staff and the committee get it whatever the signature, schoolmates only next to the name */
  team_id: string | null
  /** The author, or a confirmed member of the team */
  is_mine: boolean
  can_edit: boolean
  /** The newest first; null when they are not for this viewer */
  reviews: Review[] | null
}

const ROW = `author_id, reviewer_id, revision_count, is_hidden, hidden_reason, public_hold, created_at, submitted_at,
  public_author_label,
  ${DRAFT_COLUMNS},
  schools(name_ru, name_kk, name_en),
  hackathons!works_hackathon_id_fkey(id, title, status, submission_deadline, ends_at),
  teams!works_team_id_fkey(id, name, owner_id,
    team_members(user_id, is_lead, joined_at, profiles(display_name, avatar_preset)))` as const

async function readRow(supabase: Client, id: string) {
  const { data, error } = await supabase.from('works').select(ROW).eq('id', id).maybeSingle()
  check('works.row', error)
  return data
}
type Row = NonNullable<Awaited<ReturnType<typeof readRow>>>

/** RLS gives the row to the staff and the committee as well: only `is_mine` says that the work is mine. */
async function readWork(supabase: Client, id: string): Promise<{ work: MaskedWork | null; row: Row | null }> {
  const [{ data, error }, row] = await Promise.all([supabase.rpc('get_work', { p_work_id: id }), readRow(supabase, id)])
  check('works.work', error)
  return { work: data as MaskedWork | null, row }
}

/** `open`: it takes materials now, on its own page and from the lead only (P4-S15). */
function hackathonOf(row: Row['hackathons']): OwnWork['hackathon'] {
  if (!row) return null
  return { id: row.id, title: row.title, open: takesMaterials(row) }
}

/** Handed in to its hackathon (G5). The table does not show which work a team has handed in (G6). */
async function isFinal(supabase: Client, id: string, hackathon: { id: string } | null): Promise<boolean> {
  if (!hackathon) return false
  const { data, error } = await supabase.rpc('hackathon_submissions', { p_hackathon_id: hackathon.id })
  check('works.final', error)
  return data!.some(({ work_id }) => work_id === id)
}

/** What a teacher has said last. A defence recorded later is a second «reviewed»: the words before it still count. */
function feedbackOf(reviews: Review[], locale: Locale): WorkFeedback | null {
  const [last] = reviews
  if (!last) return null
  const other = reviews.findIndex(({ decision }) => decision !== last.decision)
  const said = reviews.slice(0, other < 0 ? undefined : other).find(({ comment }) => comment) ?? last
  return {
    decision: last.decision,
    reviewer: said.reviewer,
    comment: said.comment,
    grade: last.grade,
    date: formatShortDate(said.created_at, locale),
  }
}

/** Why the work is hidden. The words of the school went to the author alone, in a notification (`moderate_work`). */
async function hiddenOf(supabase: Client, id: string, row: Row): Promise<OwnWork['hidden']> {
  if (!row.is_hidden) return null
  if (row.hidden_reason === 'reports') return 'reports'
  const { data, error } = await supabase
    .from('notifications')
    .select('payload')
    .eq('kind', 'work.hidden')
    .eq('payload->>work_id', id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  check('works.reason', error)
  const { reason } = (data?.payload ?? {}) as { reason?: unknown }
  return { reason: typeof reason === 'string' ? reason : null }
}

/** The owner, the other leads, then in the order they came */
function teamOf(team: NonNullable<Row['teams']>): NonNullable<OwnWork['team']> {
  const rank = (one: { user_id: string; is_lead: boolean }) => (one.user_id === team.owner_id ? 0 : one.is_lead ? 1 : 2)
  return {
    id: team.id,
    name: team.name,
    members: team.team_members
      .toSorted((a, b) => rank(a) - rank(b) || Date.parse(a.joined_at) - Date.parse(b.joined_at))
      // Nobody may read the name of an account that the school no longer confirms; `total` still counts it.
      .flatMap(({ profiles: person }) =>
        person ? [{ name: person.display_name, avatar: artOf(person.avatar_preset) }] : [],
      ),
    total: team.team_members.length,
  }
}

async function readOwn(supabase: Client, viewer: Viewer, work: MaskedWork, row: Row, locale: Locale): Promise<OwnWork> {
  const [certificate, final, hidden] = await Promise.all([
    supabase
      .from('certificates')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', viewer.id)
      .eq('work_id', work.id)
      .eq('kind', 'project_defense')
      .eq('status', 'issued'),
    isFinal(supabase, work.id, row.hackathons),
    hiddenOf(supabase, work.id, row),
  ])
  check('works.certificate', certificate.error)
  const reviews = work.reviews ?? []
  return {
    isAuthor: row.author_id === viewer.id,
    canEdit: work.can_edit,
    round: row.revision_count + 1,
    timeline: timelineFromWork({
      createdAt: row.created_at,
      submittedAt: row.submitted_at,
      status: work.status,
      reviews,
    }).map(({ kind, at }) => ({ kind, date: formatShortDate(at, locale) })),
    feedback: feedbackOf(reviews, locale),
    hidden,
    team: row.teams && teamOf(row.teams),
    hackathon: hackathonOf(row.hackathons),
    final,
    hasCertificate: (certificate.count ?? 0) > 0,
  }
}

/** Behind the name of a work signed with the name. Of the others the database tells the staff the author, not the page. */
async function readAuthorCard(supabase: Client, work: MaskedWork, locale: Locale): Promise<AuthorCard | null> {
  if (work.is_mine || work.author_display !== 'name' || !work.author_id) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name, avatar_preset, grade, skills')
    .eq('id', work.author_id)
    .maybeSingle()
  check('works.author', error)
  return (
    data && {
      name: data.display_name,
      avatar: artOf(data.avatar_preset),
      grade: data.grade ? formatGrade(data.grade, locale) : null,
      skills: data.skills,
    }
  )
}

/**
 * Its school, and whether a report keeps it out of the showcase. `get_work` tells neither: without the row, the work is
 * public or of my own school, and the showcase has a page of every public one that nobody has reported.
 */
async function placeOf(
  supabase: Client,
  viewer: Viewer,
  work: MaskedWork,
  row: Row | null,
  locale: Locale,
): Promise<Pick<WorkPage, 'school' | 'held'>> {
  if (row?.schools) return { school: named(row.schools, locale), ...(row.public_hold && { held: true }) }
  const isPublic = work.visibility === 'public'
  if (isPublic) {
    const { data, error } = await supabase.rpc('showcase_work', { p_work_id: work.id })
    check('works.school', error)
    const { school } = (data ?? {}) as { school?: PublicSchool }
    if (school) return { school: schoolName(school, locale) }
  }
  const held = isPublic && { held: true as const }
  if (!viewer.schoolId) return { school: '', ...held }
  const { data, error } = await supabase
    .from('schools')
    .select('name_ru, name_kk, name_en')
    .eq('id', viewer.schoolId)
    .maybeSingle()
  check('works.school', error)
  return { school: data ? named(data, locale) : '', ...held }
}

/**
 * «Ищут: …» for readers outside the team, wherever the card of the list says it: of a reviewed work signed with the name.
 * Next to a pseudonym the team would tell who is behind it (N5).
 */
async function readWanted(
  supabase: Client,
  viewer: Viewer,
  work: MaskedWork,
  row: Row | null,
): Promise<WorkPage['wanted']> {
  const listed = work.status === 'reviewed' && work.visibility !== 'private' && !row?.is_hidden
  if (work.is_mine || !listed || work.author_display !== 'name' || !work.team_id) return null
  const role = (await wantedRoles(supabase, viewer, [work])).get(work.team_id)
  return role ? { teamId: work.team_id, role } : null
}

/** null when the work does not exist for this viewer. */
export async function getWorkPage(viewer: Viewer, id: string, locale: Locale): Promise<WorkPage | null> {
  const supabase = await createClient()
  const { work, row } = await readWork(supabase, id)
  if (!work) return null
  const [content, place, authorCard, wanted, own] = await Promise.all([
    readContent(supabase, work, locale),
    placeOf(supabase, viewer, work, row, locale),
    readAuthorCard(supabase, work, locale),
    readWanted(supabase, viewer, work, row),
    work.is_mine && row ? readOwn(supabase, viewer, work, row, locale) : null,
  ])
  return {
    ...content,
    ...place,
    // A returned work was reviewed too, but it is not «Проверено».
    reviewedOn: work.status === 'reviewed' ? content.reviewedOn : null,
    status: work.status,
    visibility: work.visibility,
    authorDisplay: work.author_display,
    authorCard,
    wanted,
    own,
  }
}

// The form ---------------------------------------------------------------------------------------------------

/** A hackathon that a new work is meant for, when I can see it */
async function readHackathon(supabase: Client, id: string) {
  const { data, error } = await supabase.from('hackathons').select('id, title').eq('id', id).maybeSingle()
  check('works.hackathon', error)
  return data
}

/**
 * The builder and the editor: a work of mine or of my team in any status, null for everybody else; without an `id` an empty
 * form. Whether this viewer may start a work at all is decided by the page and by the database.
 */
export async function getWorkForm(
  viewer: Viewer,
  { id, hackathonId }: { id?: string; hackathonId?: string },
  locale: Locale,
): Promise<WorkForm | null> {
  const supabase = await createClient()
  const [saved, hackathon, me, sizes, reviewers] = await Promise.all([
    id ? readWork(supabase, id) : null,
    !id && hackathonId ? readHackathon(supabase, hackathonId) : null,
    supabase.from('profile_private').select('pseudonym, author_display_default').eq('user_id', viewer.id).maybeSingle(),
    supabase.from('work_files').select('size_bytes').eq('uploaded_by', viewer.id).limit(LIST),
    getCurators(viewer),
  ])
  check('works.signature', me.error)
  check('works.used', sizes.error)

  const usedBytes = sizes.data!.reduce((sum, { size_bytes }) => sum + size_bytes, 0)
  const signature = {
    pseudonym: me.data?.pseudonym ?? '',
    name: viewer.displayName,
    // As `private.public_name_allowed`: guests never read the name of a younger student (docs/01 §7.5).
    young: viewer.role === 'student' && (viewer.grade === null || viewer.grade <= 8),
  }
  if (!saved) {
    return {
      viewerId: viewer.id,
      values: {
        id: null,
        type: hackathon && 'project',
        title: '',
        description: '',
        subject: '',
        tags: [],
        links: [],
        visibility: 'school',
        authorDisplay: me.data?.author_display_default ?? 'pseudonym',
        reviewerId: null,
      },
      version: null,
      status: null,
      files: [],
      hasCover: false,
      signature,
      young: signature.young,
      author: null,
      team: null,
      withOthers: false,
      hackathon,
      handInAt: null,
      reviewers,
      usedBytes,
      round: 1,
      feedback: null,
      final: false,
    }
  }

  const { work, row } = saved
  if (!work?.is_mine || !row) return null
  const own = row.author_id === viewer.id
  const place = hackathonOf(row.hackathons)
  const [content, final] = await Promise.all([
    readContent(supabase, work, locale),
    isFinal(supabase, work.id, row.hackathons),
  ])
  return {
    viewerId: viewer.id,
    values: {
      id: work.id,
      ...draftOf(row),
      // Whoever has left the school is no choice any more.
      reviewerId: reviewers.find((one) => one.id === row.reviewer_id)?.id ?? null,
    },
    version: row.updated_at,
    status: work.status,
    files: content.files.map((file, i) => ({ ...file, sizeBytes: work.files[i]!.size_bytes })),
    hasCover: work.cover_path !== null,
    signature: own ? signature : null,
    young: own ? signature.young : signedOf(row).young,
    author: content.author,
    team: row.teams && { id: row.teams.id, name: row.teams.name },
    withOthers: row.teams?.team_members.some((one) => one.user_id !== viewer.id) ?? false,
    hackathon: place && { id: place.id, title: place.title },
    handInAt: place?.open && row.teams ? place.id : null,
    reviewers,
    usedBytes,
    round: row.revision_count + 1,
    feedback: feedbackOf(work.reviews ?? [], locale),
    final,
  }
}
