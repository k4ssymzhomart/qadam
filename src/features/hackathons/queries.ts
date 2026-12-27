// Reads for the hackathon screens (P4 §6). RLS decides which rows come back; dates and numbers leave here as text in the
// reader's language. Who organises is decided here, on the server: teams with their people and materials reach nobody else.
import 'server-only'
import { isArtName } from '@/config/art'
import { neutralFileName, fileKind } from '@/features/works/files'
import { readWorkLinks } from '@/features/works/links'
import { signPaths, type StoredFile } from '@/features/works/sign'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateRange, formatFileSize, formatShortDateTime, toAlmatyLocal } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import {
  closesAt,
  deadlineLeft,
  hackathonStages,
  hackathonViewState,
  nextOrganiserStatus,
  shownStatus,
  teamFits,
} from './state'
import type {
  HackathonCardItem,
  HackathonFormValues,
  HackathonPage,
  HackathonStatus,
  OrganiserTeam,
  PartnerItem,
  TeacherHackathon,
  TeamPerson,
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

/** The beginning or the end of the registration, while it is ahead and still means something */
const registrationTime = (status: HackathonStatus, at: string | null, locale: Locale, now: Date) => {
  const open = status === 'announced' || status === 'registration_open'
  return open && at && Date.parse(at) > now.getTime() ? formatShortDateTime(at, locale) : null
}
/** What the pill says, to the organisers too */
const pillOf = (
  row: { status: HackathonStatus; registration_opens_at: string | null; registration_closes_at: string | null },
  now: Date,
) =>
  shownStatus({
    status: row.status,
    registrationOpensAt: row.registration_opens_at,
    registrationClosesAt: row.registration_closes_at,
    now,
  })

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
      `id, school_id, title, summary, status, starts_at, ends_at, registration_opens_at, registration_closes_at,
      min_team_size, max_team_size, partners(${PARTNER}), hackathon_teams(id)`,
    )
    .order('starts_at', { ascending: false })
    .limit(LIST)
  check('hackathons.cards', error)
  return data!.toSorted(byInterest).map((row) => ({
    id: row.id,
    href: `/hackathons/${row.id}`,
    title: row.title,
    summary: row.summary,
    status: pillOf(row, now),
    dates: formatDateRange(row.starts_at, row.ends_at, locale),
    teamSize: { min: row.min_team_size, max: row.max_team_size },
    registrationUntil: registrationTime(row.status, row.registration_closes_at, locale, now),
    partners: partnersOf(supabase, [row.partners], locale),
    teams: seesTeams(viewer, row.school_id) ? row.hackathon_teams.length : null,
  }))
}

/** `/teacher/hackathons`: those of my school. Only verified staff: others would read a wrong number of teams. */
export async function getTeacherHackathons(
  viewer: Viewer,
  locale: Locale,
  now: Date = new Date(),
): Promise<TeacherHackathon[]> {
  if (!viewer.isStaff || !viewer.schoolId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('hackathons')
    .select('id, title, status, starts_at, ends_at, registration_opens_at, registration_closes_at, hackathon_teams(id)')
    .eq('school_id', viewer.schoolId)
    .order('starts_at', { ascending: false })
    .limit(LIST)
  check('hackathons.teacher', error)
  return data!.toSorted(byInterest).map((row) => ({
    id: row.id,
    href: `/hackathons/${row.id}`,
    title: row.title,
    status: pillOf(row, now),
    dates: formatDateRange(row.starts_at, row.ends_at, locale),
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

type Profile = { display_name: string; avatar_preset: string | null } | null
/** Without the id of the person: nothing on the page needs it */
const teamPerson = ({ profiles: person }: { profiles: Profile }): TeamPerson => ({
  name: person?.display_name ?? null,
  avatar: person?.avatar_preset && isArtName(person.avatar_preset) ? person.avatar_preset : null,
})

/**
 * Whom the school does not confirm any more stays in the team until its lead takes them out, but counts no longer: the
 * registration goes by `private.confirmed_team_members`. Their mates cannot read the profile, and for the staff, who
 * could, it is left out here.
 */
const confirmed = <T extends { school_verified_at: string | null }>(person: T | null) =>
  person?.school_verified_at ? person : null
const sizeOf = (team: { team_members: { profiles: { school_verified_at: string | null } | null }[] }) =>
  team.team_members.filter(({ profiles }) => confirmed(profiles)).length

/**
 * What a team has handed in, and when. `hackathon_submissions` tells it to the members of the team, the staff of the
 * school and the admin; the table tells nobody (N5). `work_id` is null once the work is deleted: no type says so.
 */
type HandedIn = { team_id: string; work_id: string | null; submitted_at: string }
type SubmittedWork = { body: string | null; links: unknown; files: StoredFile[] }

/** Registered teams with their people and final materials, for the organisers only. */
async function organiserTeams(
  supabase: Client,
  hackathon: { id: string; min_team_size: number },
  handedIn: readonly HandedIn[],
  locale: Locale,
): Promise<OrganiserTeam[]> {
  const [{ data: rows, error }, works] = await Promise.all([
    supabase
      .from('hackathon_teams')
      .select(
        `team_id, registered_at,
        teams(name, owner_id,
          team_members(user_id, is_lead, joined_at, profiles(display_name, grade, school_verified_at)))`,
      )
      .eq('hackathon_id', hackathon.id)
      .order('registered_at')
      .limit(LIST),
    // `get_work` gives staff the original file names, and it alone decides who gets them (N5).
    Promise.all(
      handedIn
        .flatMap(({ team_id, work_id }) => (work_id ? [{ team_id, work_id }] : []))
        .map(async ({ team_id, work_id }) => {
          const { data, error: unread } = await supabase.rpc('get_work', { p_work_id: work_id })
          check('hackathons.work', unread)
          return { team_id, work_id, work: data as SubmittedWork | null }
        }),
    ),
  ])
  check('hackathons.organiser', error)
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
                  sizeLabel: formatFileSize(file.size_bytes, locale),
                  thumbUrl: isImage(file) ? (thumbs.get(file.storage_path) ?? null) : null,
                })),
                links: readWorkLinks(work.links),
              },
            ] as const,
          ]
        : [],
    ),
  )
  const sentAt = new Map(handedIn.map((one) => [one.team_id, formatShortDateTime(one.submitted_at, locale)]))

  return rows!.flatMap(({ teams: team, ...row }) =>
    team
      ? [
          {
            id: row.team_id,
            name: team.name,
            members: inOrder(team).map(({ profiles }) => {
              const person = confirmed(profiles)
              return {
                name: person?.display_name ?? null,
                grade: person?.grade ? formatGrade(person.grade, locale) : null,
              }
            }),
            size: sizeOf(team),
            registeredAt: formatShortDateTime(row.registered_at, locale),
            submittedAt: sentAt.get(row.team_id) ?? null,
            belowMin: sizeOf(team) < hackathon.min_team_size,
            submission: submissions.get(row.team_id) ?? null,
          },
        ]
      : [],
  )
}

export async function getHackathonPage(
  viewer: Viewer,
  id: string,
  locale: Locale,
  now: Date = new Date(),
): Promise<HackathonPage | null> {
  const supabase = await createClient()
  const [{ data: row, error }, { data: places, error: noPlaces }, { data: mine, error: noTeams }, sent, certificate] =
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
          `id, name, owner_id, hackathon_teams(hackathon_id), me:team_members!inner(user_id),
          team_members(user_id, is_lead, joined_at, profiles(display_name, avatar_preset, school_verified_at))`,
        )
        .eq('me.user_id', viewer.id)
        .order('created_at', { ascending: false })
        .limit(LIST),
      supabase.rpc('hackathon_submissions', { p_hackathon_id: id }),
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
  check('hackathons.submissions', sent.error)
  check('hackathons.certificate', certificate.error)
  if (!row) return null

  const ownSchool = viewer.schoolId === row.school_id
  const eligible = viewer.isStudentMember && ownSchool
  const unconfirmed = viewer.role === 'student' && !viewer.isStudentMember && ownSchool
  const { teams, results } = seesTeams(viewer, row.school_id)
    ? { teams: places!.length, results: resultsOf(places!) }
    : await publicFacts(supabase, id)

  const handedIn: HandedIn[] = sent.data!
  const takesPart = mine!.find((team) => team.hackathon_teams?.hackathon_id === id)
  // Nobody who is not eligible: an owner whom the school has removed still reads the team, but not what it has handed in.
  const registered = eligible ? takesPart : undefined
  const led = eligible
    ? mine!
        .filter((team) => !team.hackathon_teams && leadsIt(team, viewer.id))
        .map((team) => ({ ...team, size: sizeOf(team) }))
    : []
  const isLead = registered ? leadsIt(registered, viewer.id) : false
  const submittedAt = handedIn.find(({ team_id }) => team_id === registered?.id)?.submitted_at ?? null

  const state = hackathonViewState({
    status: row.status,
    registrationOpensAt: row.registration_opens_at,
    registrationClosesAt: row.registration_closes_at,
    submissionDeadline: row.submission_deadline,
    endsAt: row.ends_at,
    eligible,
    unconfirmed,
    registered: takesPart && (eligible || unconfirmed) ? { isLead, submittedAt } : null,
    led,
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
    shownStatus: pillOf(row, now),
    dates: formatDateRange(row.starts_at, row.ends_at, locale),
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
    }).map(({ key, at, state: stage }) => ({ key, date: at && formatShortDateTime(at, locale), state: stage })),
    state,
    ownSchool,
    registrationFrom: registrationTime(row.status, row.registration_opens_at, locale, now),
    registrationUntil: registrationTime(row.status, row.registration_closes_at, locale, now),
    submitUntil: formatShortDateTime(closesAt(row), locale),
    timeLeft: row.status === 'in_progress' ? deadlineLeft(closesAt(row), now) : null,
    myTeam: registered
      ? {
          id: registered.id,
          name: registered.name,
          isLead,
          members: inOrder(registered).map(teamPerson),
          submittedAt: submittedAt && formatShortDateTime(submittedAt, locale),
        }
      : null,
    ledTeams: led.map((team) => ({
      id: team.id,
      name: team.name,
      members: inOrder(team).map(teamPerson),
      size: team.size,
      fits: teamFits(team.size, row.min_team_size, row.max_team_size),
    })),
    results: row.status === 'finished' ? results : [],
    organiser: organises
      ? { teams: await organiserTeams(supabase, row, handedIn, locale), next: nextOrganiserStatus(row.status) }
      : null,
  }
}

type Results = HackathonPage['results']
const resultsOf = (places: { rank: number | null; teams: { name: string } | null }[]): Results =>
  places
    .flatMap(({ rank, teams: team }) => (rank !== null && team ? [{ rank, team: team.name }] : []))
    .toSorted((a, b) => a.rank - b.rank)

/**
 * For readers of the announcement who cannot see the teams: the showcase knows how many there are and, after the end, who has
 * which place. They find only public hackathons, and it holds the last 50 of those.
 */
async function publicFacts(supabase: Client, id: string): Promise<{ teams: number; results: Results }> {
  const { data, error } = await supabase.rpc('showcase_hackathons', { p_limit: 50 })
  check('hackathons.showcase', error)
  const row = data!.find((hackathon) => hackathon.id === id)
  const places = (row?.results ?? []) as { place: number; team: string }[]
  return { teams: row?.teams_count ?? 0, results: places.map(({ place, team }) => ({ rank: place, team })) }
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

/** What the organiser's form shows and `saveHackathon` checks */
export const HACKATHON_FORM = `id, school_id, title, summary, description, status, visibility, partner_id,
  registration_opens_at, registration_closes_at, starts_at, ends_at, submission_deadline, min_team_size, max_team_size,
  max_teams` as const
type FormRow = Pick<
  Database['public']['Tables']['hackathons']['Row'],
  | 'id'
  | 'title'
  | 'summary'
  | 'description'
  | 'visibility'
  | 'partner_id'
  | 'registration_opens_at'
  | 'registration_closes_at'
  | 'starts_at'
  | 'ends_at'
  | 'submission_deadline'
  | 'min_team_size'
  | 'max_team_size'
  | 'max_teams'
>
export function formValues(row: FormRow): HackathonFormValues {
  const local = (at: string | null) => (at ? toAlmatyLocal(at) : '')
  return {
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
  }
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
    .select(HACKATHON_FORM)
    .eq('id', id)
    .maybeSingle()
  check('hackathons.form', unread)
  if (!row || row.school_id !== viewer.schoolId) return null
  return { values: formValues(row), status: row.status, partners: options, locked: lockedFields(row.status) }
}
