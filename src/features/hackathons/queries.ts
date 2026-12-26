// Reads for the hackathon screens (P4 §6). RLS decides which rows come back; dates and numbers leave here as text in the
// reader's language. Who organises is decided here, on the server: teams with their people and materials reach nobody else.
import 'server-only'
import { isArtName } from '@/config/art'
import { neutralFileName, fileKind } from '@/features/works/files'
import { readWorkLinks } from '@/features/works/links'
import { signPaths, type StoredFile } from '@/features/works/sign'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatNumber, formatShortDate, formatTime, toAlmatyLocal } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import { deadlineLeft, hackathonStages, hackathonViewState, nextOrganiserStatus, teamFits } from './state'
import type {
  HackathonCardItem,
  HackathonFormValues,
  HackathonPage,
  HackathonStatus,
  LedTeam,
  OrganiserTeam,
  PartnerItem,
  TeacherHackathon,
} from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type Names = { name_ru: string; name_kk: string | null; name_en: string | null }
type Partner = Names & { id: string; seal_path: string | null }

/** What PostgREST returns at most in one answer (`max_rows`). */
const LIST = 1000

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}
const named = (row: Names, locale: Locale) => row[`name_${locale}`] ?? row.name_ru
/** «20–21 дек.», «30 нояб. – 2 дек.» */
const dateRange = (from: string, to: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Almaty',
  }).formatRange(new Date(from), new Date(to))
/** «18 дек., 18:00» */
const moment = (at: string, locale: Locale) => `${formatShortDate(at, locale)}, ${formatTime(at, locale)}`
/** «2,4 МБ» */
const sizeLabel = (bytes: number, locale: Locale) => {
  const mb = bytes / 1024 / 1024
  const unit = mb < 0.1 ? 'kilobyte' : 'megabyte'
  const value = mb < 0.1 ? Math.max(1, bytes / 1024) : mb
  return formatNumber(value, locale, { style: 'unit', unit, maximumFractionDigits: mb < 0.1 ? 0 : 1 })
}

const PARTNER = 'id, name_ru, name_kk, name_en, seal_path' as const
/** Each partner once, in the given order. The bucket is public: its policy would refuse a signature to all but the admin. */
function partnersOf(supabase: Client, rows: (Partner | null)[], locale: Locale): PartnerItem[] {
  const once = new Map(rows.filter((row) => row !== null).map((row) => [row.id, row]))
  return [...once.values()].map((row) => ({
    name: named(row, locale),
    sealUrl: row.seal_path && supabase.storage.from('partner-assets').getPublicUrl(row.seal_path).data.publicUrl,
  }))
}

/** RLS returns the teams of a hackathon only to its own school: for others «0» would be wrong. */
const seesTeams = (viewer: Viewer, schoolId: string) =>
  viewer.isAdmin || ((viewer.isStaff || viewer.isStudentMember) && viewer.schoolId === schoolId)

type Ordered = { status: HackathonStatus; starts_at: string }
const ORDER: Record<HackathonStatus, number> = {
  registration_open: 0,
  in_progress: 1,
  announced: 2,
  judging: 3,
  finished: 3,
}
/** What one can still join or do comes first, the nearest on top; what is over follows, the latest on top. */
const byInterest = (a: Ordered, b: Ordered) =>
  ORDER[a.status] - ORDER[b.status] ||
  (ORDER[a.status] < 3 ? 1 : -1) * (Date.parse(a.starts_at) - Date.parse(b.starts_at))

/** While the registration can still be used */
const registrationUntil = (
  row: { status: HackathonStatus; registration_closes_at: string | null },
  locale: Locale,
  now: Date,
) => {
  const open = row.status === 'announced' || row.status === 'registration_open'
  const closes = row.registration_closes_at
  return open && closes && Date.parse(closes) > now.getTime() ? moment(closes, locale) : null
}

// Lists ------------------------------------------------------------------------------------------------------

export async function getHackathonCards(
  viewer: Viewer,
  locale: Locale,
  now: Date = new Date(),
): Promise<HackathonCardItem[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('hackathons')
    .select(
      `id, school_id, title, summary, status, starts_at, ends_at, registration_closes_at, min_team_size, max_team_size,
      partners(${PARTNER}), hackathon_teams(id)`,
    )
    .order('starts_at', { ascending: false })
    .limit(LIST)
  check('hackathons.cards', error)
  return data!.toSorted(byInterest).map((row) => ({
    id: row.id,
    href: `/hackathons/${row.id}`,
    title: row.title,
    summary: row.summary,
    status: row.status,
    dates: dateRange(row.starts_at, row.ends_at, locale),
    teamSize: { min: row.min_team_size, max: row.max_team_size },
    registrationUntil: registrationUntil(row, locale, now),
    partners: partnersOf(supabase, [row.partners], locale),
    teams: seesTeams(viewer, row.school_id) ? row.hackathon_teams.length : null,
  }))
}

/** `/teacher/hackathons`: those of my school. Only verified staff: others would read a wrong number of teams. */
export async function getTeacherHackathons(viewer: Viewer, locale: Locale): Promise<TeacherHackathon[]> {
  if (!viewer.isStaff || !viewer.schoolId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('hackathons')
    .select('id, title, status, starts_at, ends_at, hackathon_teams(id)')
    .eq('school_id', viewer.schoolId)
    .order('starts_at', { ascending: false })
    .limit(LIST)
  check('hackathons.teacher', error)
  return data!.toSorted(byInterest).map((row) => ({
    id: row.id,
    href: `/hackathons/${row.id}`,
    title: row.title,
    status: row.status,
    dates: dateRange(row.starts_at, row.ends_at, locale),
    teams: row.hackathon_teams.length,
  }))
}

// The page ---------------------------------------------------------------------------------------------------

type Member = { user_id: string; is_lead: boolean; joined_at: string }
/** The owner, then in the order they came */
const inOrder = <T extends Member>(team: { owner_id: string; team_members: T[] }) =>
  team.team_members.toSorted(
    (a, b) =>
      Number(b.user_id === team.owner_id) - Number(a.user_id === team.owner_id) ||
      Date.parse(a.joined_at) - Date.parse(b.joined_at),
  )
const leadsIt = (team: { owner_id: string; team_members: Member[] }, userId: string) =>
  team.owner_id === userId || team.team_members.some((member) => member.user_id === userId && member.is_lead)

type SubmittedWork = { body: string | null; links: unknown; files: StoredFile[] }

/** Registered teams with their people and final materials, for the organisers only. */
async function organiserTeams(
  supabase: Client,
  hackathon: { id: string; min_team_size: number },
  locale: Locale,
): Promise<OrganiserTeam[]> {
  const [{ data: rows, error }, { data: sent, error: noWorks }] = await Promise.all([
    supabase
      .from('hackathon_teams')
      .select(
        `team_id, registered_at, submitted_at,
        teams(name, owner_id, team_members(user_id, is_lead, joined_at, profiles(display_name, grade)))`,
      )
      .eq('hackathon_id', hackathon.id)
      .order('registered_at')
      .limit(LIST),
    supabase.rpc('hackathon_submissions', { p_hackathon_id: hackathon.id }),
  ])
  check('hackathons.organiser', error)
  check('hackathons.submissions', noWorks)

  // `get_work` gives staff the original file names, and it alone decides who gets them (N5).
  const works = await Promise.all(
    sent!.map(async ({ team_id, work_id }) => {
      const { data, error: unread } = await supabase.rpc('get_work', { p_work_id: work_id })
      check('hackathons.work', unread)
      return { team_id, work_id, work: data as SubmittedWork | null }
    }),
  )
  const isImage = (file: StoredFile) => fileKind(file.mime_type) === 'image'
  const pictures = works.flatMap(({ work }) => work?.files.filter(isImage).map((file) => file.storage_path) ?? [])
  const thumbs = await signPaths(supabase, pictures)
  const submissions = new Map(
    works.flatMap(({ team_id, work_id, work }) =>
      work
        ? [
            [
              team_id,
              {
                workId: work_id,
                description: work.body ?? '',
                files: work.files.map((file) => ({
                  id: file.id,
                  position: file.position,
                  name: file.file_name ?? neutralFileName(file.position, file.mime_type),
                  kind: fileKind(file.mime_type),
                  sizeLabel: sizeLabel(file.size_bytes, locale),
                  thumbUrl: isImage(file) ? (thumbs.get(file.storage_path) ?? null) : null,
                })),
                links: readWorkLinks(work.links),
              },
            ] as const,
          ]
        : [],
    ),
  )

  return rows!.flatMap(({ teams: team, ...row }) =>
    team
      ? [
          {
            id: row.team_id,
            name: team.name,
            members: inOrder(team).map(({ profiles: person }) => ({
              name: person?.display_name ?? null,
              grade: person?.grade ? formatGrade(person.grade, locale) : null,
            })),
            registeredAt: moment(row.registered_at, locale),
            submittedAt: row.submitted_at && moment(row.submitted_at, locale),
            belowMin: team.team_members.length < hackathon.min_team_size,
            submission: submissions.get(row.team_id) ?? null,
          },
        ]
      : [],
  )
}

/** `size` counts everybody: `members` leaves out people whose name nobody may read any more. */
export type LedTeamWithSize = LedTeam & { size: number }
export type HackathonPageData = Omit<HackathonPage, 'ledTeams'> & {
  ledTeams: LedTeamWithSize[]
  /** «До дедлайна {time}», while the materials are taken */
  timeLeft: ReturnType<typeof deadlineLeft>
}

export async function getHackathonPage(
  viewer: Viewer,
  id: string,
  locale: Locale,
  now: Date = new Date(),
): Promise<HackathonPageData | null> {
  const supabase = await createClient()
  const [{ data: row, error }, { data: places, error: noPlaces }, { data: mine, error: noTeams }, certificate] =
    await Promise.all([
      supabase
        .from('hackathons')
        .select(
          `id, school_id, title, summary, description, status, starts_at, ends_at, registration_opens_at,
          registration_closes_at, submission_deadline, min_team_size, max_team_size, max_teams, partners(${PARTNER}),
          schools(school_partners(on_certificates, sort_order, partners(${PARTNER})))`,
        )
        .eq('id', id)
        .maybeSingle(),
      supabase.from('hackathon_teams').select('team_id, rank, teams(name)').eq('hackathon_id', id).limit(LIST),
      supabase
        .from('teams')
        .select(
          `id, name, owner_id, hackathon_teams(hackathon_id, submitted_at), me:team_members!inner(user_id),
          team_members(user_id, is_lead, joined_at, profiles(display_name, avatar_preset))`,
        )
        .eq('me.user_id', viewer.id)
        .order('created_at', { ascending: false })
        .limit(LIST),
      supabase
        .from('certificates')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', viewer.id)
        .eq('hackathon_id', id)
        .eq('status', 'issued'),
    ])
  check('hackathons.page', error)
  check('hackathons.places', noPlaces)
  check('hackathons.teams', noTeams)
  check('hackathons.certificate', certificate.error)
  if (!row) return null

  const eligible = viewer.isStudentMember && viewer.schoolId === row.school_id
  const teams = seesTeams(viewer, row.school_id) ? places!.length : await publicCount(supabase, id)

  const registered = mine!.find((team) => team.hackathon_teams?.hackathon_id === id)
  const led = eligible ? mine!.filter((team) => !team.hackathon_teams && leadsIt(team, viewer.id)) : []
  const isLead = registered ? leadsIt(registered, viewer.id) : false
  const submittedAt = registered?.hackathon_teams?.submitted_at ?? null
  // As `hackathonViewState` counts: without a deadline, materials are taken until the end.
  const closesAt = row.submission_deadline ?? row.ends_at

  const state = hackathonViewState({
    status: row.status,
    registrationOpensAt: row.registration_opens_at,
    registrationClosesAt: row.registration_closes_at,
    submissionDeadline: row.submission_deadline,
    endsAt: row.ends_at,
    eligible,
    registered: registered ? { isLead, submittedAt } : null,
    led: led.map((team) => ({ size: team.team_members.length })),
    minTeamSize: row.min_team_size,
    maxTeamSize: row.max_team_size,
    maxTeams: row.max_teams,
    teams,
    hasCertificate: (certificate.count ?? 0) > 0,
    now,
  })
  const organises = viewer.isAdmin || (viewer.isStaff && viewer.schoolId === row.school_id)
  const onCertificates = (row.schools?.school_partners ?? [])
    .filter((partner) => partner.on_certificates)
    .toSorted((a, b) => a.sort_order - b.sort_order)

  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    description: row.description,
    status: row.status,
    dates: dateRange(row.starts_at, row.ends_at, locale),
    teamSize: { min: row.min_team_size, max: row.max_team_size },
    maxTeams: row.max_teams,
    teams,
    partners: partnersOf(supabase, [row.partners, ...onCertificates.map((partner) => partner.partners)], locale),
    stages: hackathonStages({
      registrationOpensAt: row.registration_opens_at,
      registrationClosesAt: row.registration_closes_at,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      submissionDeadline: row.submission_deadline,
      status: row.status,
      now,
    }).map(({ key, at, state: stage }) => ({ key, date: at && moment(at, locale), state: stage })),
    state,
    registrationUntil: registrationUntil(row, locale, now),
    submitUntil: moment(closesAt, locale),
    timeLeft: row.status === 'in_progress' ? deadlineLeft(closesAt, now) : null,
    myTeam: registered
      ? {
          id: registered.id,
          name: registered.name,
          isLead,
          members: inOrder(registered).map(({ user_id, profiles: person }) => ({
            id: user_id,
            name: person?.display_name ?? null,
            avatar: person?.avatar_preset && isArtName(person.avatar_preset) ? person.avatar_preset : null,
          })),
          submittedAt: submittedAt && moment(submittedAt, locale),
        }
      : null,
    ledTeams: led.map((team) => ({
      id: team.id,
      name: team.name,
      members: inOrder(team).flatMap(({ profiles: person }) => (person ? [person.display_name] : [])),
      size: team.team_members.length,
      fits: teamFits(team.team_members.length, row.min_team_size, row.max_team_size),
    })),
    results:
      row.status === 'finished'
        ? places!
            .flatMap(({ rank, teams: team }) => (rank !== null && team ? [{ rank, team: team.name }] : []))
            .toSorted((a, b) => a.rank - b.rank)
        : [],
    organiser: organises
      ? { teams: await organiserTeams(supabase, row, locale), next: nextOrganiserStatus(row.status) }
      : null,
  }
}

/** For readers of the announcement from elsewhere: the showcase knows the number, and nothing about the teams. */
async function publicCount(supabase: Client, id: string): Promise<number> {
  const { data } = await supabase.rpc('showcase_hackathons', { p_limit: 50 })
  return data?.find((hackathon) => hackathon.id === id)?.teams_count ?? 0
}

// The form ---------------------------------------------------------------------------------------------------

const BEGUN = [
  'registrationOpensAt',
  'registrationClosesAt',
  'startsAt',
  'minTeamSize',
  'maxTeamSize',
  'maxTeams',
] as const satisfies readonly (keyof HackathonFormValues)[]

/**
 * What an edit may no longer touch, because teams have already played by it (docs/01 §7.8). While a hackathon runs, its
 * materials deadline and its end may still move; the words, the partner and «Где видно» stay open in every status, since
 * making a hackathon school-only is how a school_admin acts on a report (docs/01 §7.9).
 */
export function lockedFields(status: HackathonStatus): readonly (keyof HackathonFormValues)[] {
  if (status === 'announced' || status === 'registration_open') return []
  return status === 'in_progress' ? BEGUN : [...BEGUN, 'endsAt', 'submissionDeadline']
}

const NEW: HackathonFormValues = {
  id: null,
  title: '',
  summary: '',
  description: '',
  registrationOpensAt: '',
  registrationClosesAt: '',
  startsAt: '',
  endsAt: '',
  submissionDeadline: '',
  minTeamSize: 2,
  maxTeamSize: 5,
  maxTeams: null,
  partnerId: null,
  visibility: 'school',
}

export type HackathonFormData = {
  values: HackathonFormValues
  /** null for a new one */
  status: HackathonStatus | null
  partners: { id: string; name: string }[]
  /** Fields that `saveHackathon` refuses in this status */
  locked: readonly (keyof HackathonFormValues)[]
}

/** `/teacher/hackathons?new=1` and `?edit=<id>`; null when it is not a hackathon of my school. */
export async function getHackathonForm(
  viewer: Viewer,
  id: string | null,
  locale: Locale,
): Promise<HackathonFormData | null> {
  if (!viewer.isStaff) return null
  const supabase = await createClient()
  const { data: partners, error } = await supabase
    .from('partners')
    .select('id, name_ru, name_kk, name_en')
    .eq('is_active', true)
    .order('sort_order')
    .limit(LIST)
  check('hackathons.partners', error)
  const options = partners!.map((partner) => ({ id: partner.id, name: named(partner, locale) }))
  if (!id) return { values: NEW, status: null, partners: options, locked: [] }

  const { data: row, error: unread } = await supabase
    .from('hackathons')
    .select(
      `id, school_id, title, summary, description, status, visibility, partner_id, registration_opens_at,
      registration_closes_at, starts_at, ends_at, submission_deadline, min_team_size, max_team_size, max_teams`,
    )
    .eq('id', id)
    .maybeSingle()
  check('hackathons.form', unread)
  if (!row || row.school_id !== viewer.schoolId) return null
  const local = (at: string | null) => (at ? toAlmatyLocal(at) : '')
  return {
    values: {
      id: row.id,
      title: row.title,
      summary: row.summary ?? '',
      description: row.description ?? '',
      registrationOpensAt: local(row.registration_opens_at),
      registrationClosesAt: local(row.registration_closes_at),
      startsAt: local(row.starts_at),
      endsAt: local(row.ends_at),
      submissionDeadline: local(row.submission_deadline),
      minTeamSize: row.min_team_size,
      maxTeamSize: row.max_team_size,
      maxTeams: row.max_teams,
      partnerId: row.partner_id,
      visibility: row.visibility === 'public' ? 'public' : 'school',
    },
    status: row.status,
    partners: options,
    locked: lockedFields(row.status),
  }
}
