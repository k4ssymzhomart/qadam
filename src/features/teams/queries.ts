// Reads for the team screens (P4 §6). RLS decides which rows come back; what the database would refuse is never offered.
// Role titles leave here raw (`roleLabel` has the words), dates as text in the reader's language. Applications reach
// their author and the leads, and a decline only its applicant (docs/01 §7.7).
import 'server-only'
import { isArtName } from '@/config/art'
import { PROJECT_TEAM_MAX } from '@/config/limits'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatRelative } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { rankTeamCalls } from './rank'
import type { TeamApplication, TeamCallItem, TeamPage } from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type HackathonStatus = Database['public']['Enums']['hackathon_status']
type Places = { slots: number; filled_count: number; is_open: boolean }
type Person = { display_name: string | null; grade: number | null; avatar_preset: string | null }

/** What PostgREST returns at most in one answer (`max_rows`). */
const LIST = 1000

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}
const inOrder = <T extends { sort_order: number }>(rows: T[]) => rows.toSorted((a, b) => a.sort_order - b.sort_order)

const isOpen = (role: Places) => role.is_open && role.filled_count < role.slots
const openPlaces = (roles: Places[]) => roles.filter(isOpen).reduce((n, role) => n + role.slots - role.filled_count, 0)
/** Registered for a hackathon that has begun: nobody joins, leaves or applies (`private.team_frozen`, G4). */
const isFrozen = (status: HackathonStatus | undefined) =>
  status !== undefined && status !== 'announced' && status !== 'registration_open'

type Team = { is_recruiting: boolean; team_roles: Places[]; team_members: unknown[] }
type Hackathon = { status: HackathonStatus; max_team_size: number } | null | undefined
/** «4 из 6 участников»: without a hackathon everybody who can still come; where no roles are named, that is anybody. */
const maxOf = ({ is_recruiting, team_roles: roles, team_members: { length } }: Team, hackathon: Hackathon) => {
  if (hackathon) return hackathon.max_team_size
  if (!is_recruiting) return length
  return roles.length > 0 ? Math.min(PROJECT_TEAM_MAX, length + openPlaces(roles)) : PROJECT_TEAM_MAX
}
const isFull = (team: Pick<Team, 'team_members'>, hackathon: Hackathon) =>
  team.team_members.length >= (hackathon?.max_team_size ?? PROJECT_TEAM_MAX)
/** Nobody could be accepted any more, so `apply_to_team` refuses too (G17). A team that names no roles takes anybody. */
export const isComplete = (team: Omit<Team, 'is_recruiting'>, hackathon: Hackathon) =>
  isFull(team, hackathon) || (team.team_roles.length > 0 && !team.team_roles.some(isOpen))
const accepts = (team: Team, hackathon: Hackathon) =>
  team.is_recruiting && !isFrozen(hackathon?.status) && !isComplete(team, hackathon)

/** An account that the school no longer confirms has no readable profile: the row then says so in a neutral word. */
const personOf = (profile: Person | null, locale: Locale) => ({
  name: profile?.display_name ?? null,
  avatar: profile?.avatar_preset && isArtName(profile.avatar_preset) ? profile.avatar_preset : null,
  grade: profile?.grade ? formatGrade(profile.grade, locale) : null,
})

// Cards ------------------------------------------------------------------------------------------------------

const CALL =
  `id, name, is_recruiting, team_roles(title, slots, filled_count, is_open, sort_order), team_members(user_id),
  hackathon_teams(hackathons!hackathon_teams_hackathon_id_fkey(status, max_team_size))` as const

type CallRow = {
  id: string
  name: string
  is_recruiting: boolean
  team_roles: (Places & { title: string; sort_order: number })[]
  team_members: { user_id: string }[]
  hackathon_teams: { hackathons: { status: HackathonStatus; max_team_size: number } | null } | null
}

function toCall(team: CallRow, viewer: Viewer, applied: ReadonlySet<string>): TeamCallItem {
  const hackathon = team.hackathon_teams?.hackathons
  const mine = team.team_members.some((member) => member.user_id === viewer.id)
  const looking = accepts(team, hackathon)
  return {
    id: team.id,
    href: `/teams/${team.id}`,
    name: team.name,
    roles: looking
      ? inOrder(team.team_roles)
          .filter(isOpen)
          .map((role) => ({ title: role.title, places: role.slots - role.filled_count }))
      : [],
    members: team.team_members.length,
    max: maxOf(team, hackathon),
    state: mine ? 'member' : applied.has(team.id) ? 'applied' : looking ? 'open' : 'closed',
    ...((mine || applied.has(team.id)) && !looking && { looking }),
  }
}

/**
 * Teams of my school that recruit, newest first, those that are complete at the end. Not mine, not in a running hackathon.
 * Before them each team where my application waits, also when it takes nobody any more: five of those let me apply nowhere
 * else, only the lead or I can end one, and no other list leads there.
 */
async function recruiting(supabase: Client, viewer: Viewer): Promise<TeamCallItem[]> {
  if (!viewer.schoolId) return []
  const [{ data, error }, { data: asked, error: notAsked }] = await Promise.all([
    supabase
      .from('teams')
      .select(CALL)
      .eq('school_id', viewer.schoolId)
      .eq('is_recruiting', true)
      .order('created_at', { ascending: false })
      .limit(LIST),
    supabase
      .from('teams')
      .select(`${CALL}, asked:team_applications!inner(id)`)
      .eq('asked.applicant_id', viewer.id)
      .eq('asked.status', 'pending')
      .order('created_at', { ascending: false }),
  ])
  check('teams.open', error)
  check('teams.applied', notAsked)
  const applied = new Set(asked!.map((team) => team.id))
  const others = data!.filter((team) => !applied.has(team.id) && !isFrozen(team.hackathon_teams?.hackathons?.status))
  const calls = [...asked!, ...others]
    .map((team) => toCall(team, viewer, applied))
    .filter((call) => call.state !== 'member')
  return [...calls.filter((call) => call.state !== 'closed'), ...calls.filter((call) => call.state === 'closed')]
}

type TeamsFeed = { mine: TeamCallItem[]; open: TeamCallItem[] }
/** «Мои команды», recruiting or not, then «Ищут в команду». No word of a call depends on the language: roles leave raw. */
export const getTeamsFeed: (viewer: Viewer, locale?: Locale) => Promise<TeamsFeed> = async (viewer) => {
  const supabase = await createClient()
  const [{ data, error }, open] = await Promise.all([
    supabase
      .from('teams')
      .select(`${CALL}, me:team_members!inner(user_id)`)
      .eq('me.user_id', viewer.id)
      .order('created_at', { ascending: false })
      .limit(LIST),
    recruiting(supabase, viewer),
  ])
  check('teams.mine', error)
  return { mine: data!.map((team) => toCall(team, viewer, new Set())), open }
}

/** Home: calls I can answer, those that look for my skills first. */
export async function getTeamCallsForMe(viewer: Viewer, limit: number): Promise<TeamCallItem[]> {
  const supabase = await createClient()
  const [calls, { data: me, error }] = await Promise.all([
    recruiting(supabase, viewer),
    supabase.from('profiles').select('skills').eq('id', viewer.id).maybeSingle(),
  ])
  check('teams.skills', error)
  return rankTeamCalls(
    calls.filter((call) => call.state === 'open'),
    me?.skills ?? [],
  ).slice(0, limit)
}

// The page ---------------------------------------------------------------------------------------------------

const PAGE = `id, name, description, owner_id, is_recruiting, created_at,
  team_roles(id, title, description, slots, filled_count, is_open, sort_order),
  team_members(user_id, is_lead, role_title, team_role_id, joined_at, profiles(display_name, grade, avatar_preset)),
  hackathon_teams(hackathons!hackathon_teams_hackathon_id_fkey(id, title, status, max_team_size)),
  works!works_team_id_fkey(id, title, created_at)` as const

/** Those that wait for the lead, oldest first */
async function waiting(
  supabase: Client,
  team: { id: string; team_members: unknown[] },
  hackathon: Hackathon,
  locale: Locale,
  now: Date,
): Promise<TeamApplication[]> {
  const { data, error } = await supabase
    .from('team_applications')
    .select(
      `id, message, created_at, team_roles(title, slots, filled_count),
      profiles!team_applications_applicant_id_fkey(display_name, grade, avatar_preset)`,
    )
    .eq('team_id', team.id)
    .eq('status', 'pending')
    .order('created_at')
    .limit(LIST)
  check('teams.applications', error)
  const full = isFull(team, hackathon)
  return data!.map((row) => ({
    id: row.id,
    ...personOf(row.profiles, locale),
    roleTitle: row.team_roles?.title ?? null,
    // What `decide_application` would answer; the school no longer confirms an applicant without a readable profile
    blocked: !row.profiles
      ? 'application_not_found'
      : full
        ? 'team_full'
        : row.team_roles && row.team_roles.filled_count >= row.team_roles.slots
          ? 'role_full'
          : null,
    message: row.message,
    sentAt: formatRelative(row.created_at, locale, now),
  }))
}

/** What `school_works` gives at most in one answer */
const SCHOOL_WORKS = 60

/**
 * For those outside the team: the table hides the works of others, and the list of the school says which ones everybody
 * there may see. It names the team only for a work signed with its author's name (N5). A work joins a team while it can
 * still be changed, so its review is younger than the team, and the list starts with the youngest.
 */
async function shownWorks(supabase: Client, team: { id: string; created_at: string }): Promise<TeamPage['works']> {
  const found: TeamPage['works'] = []
  for (let p_offset = 0; ; p_offset += SCHOOL_WORKS) {
    const { data, error } = await supabase.rpc('school_works', { p_limit: SCHOOL_WORKS, p_offset })
    check('teams.works', error)
    found.push(...data!.filter((work) => work.team_id === team.id).map(({ id, title }) => ({ id, title })))
    const last = data!.at(-1)
    const more = last && data!.length === SCHOOL_WORKS && Date.parse(last.reviewed_at) >= Date.parse(team.created_at)
    if (!more) return found
  }
}

export async function getTeamPage(
  viewer: Viewer,
  id: string,
  locale: Locale,
  now: Date = new Date(),
): Promise<TeamPage | null> {
  const supabase = await createClient()
  const [{ data: team, error }, { data: mine, error: noMine }, { count, error: noCount }] = await Promise.all([
    supabase.from('teams').select(PAGE).eq('id', id).maybeSingle(),
    supabase
      .from('team_applications')
      .select('id, status')
      .eq('team_id', id)
      .eq('applicant_id', viewer.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('team_applications')
      .select('id', { count: 'exact', head: true })
      .eq('applicant_id', viewer.id)
      .eq('status', 'pending'),
  ])
  check('teams.page', error)
  check('teams.application', noMine)
  check('teams.pending', noCount)
  if (!team) return null

  const own = team.team_members.find((member) => member.user_id === viewer.id)
  const me = team.owner_id === viewer.id ? 'owner' : own?.is_lead ? 'lead' : own ? 'member' : 'none'
  const leads = me === 'owner' || me === 'lead'
  const hackathon = team.hackathon_teams?.hackathons
  const titles = new Map(team.team_roles.map((role) => [role.id, role.title]))
  const rank = (member: { user_id: string; is_lead: boolean }) =>
    member.user_id === team.owner_id ? 0 : member.is_lead ? 1 : 2

  return {
    id: team.id,
    name: team.name,
    about: team.description,
    members: team.team_members
      .toSorted((a, b) => rank(a) - rank(b) || Date.parse(a.joined_at) - Date.parse(b.joined_at))
      .map((member) => ({
        id: member.user_id,
        ...personOf(member.profiles, locale),
        // A role that was renamed has its new name here too; `lead` is what the database writes for the founder.
        roleTitle:
          (member.team_role_id && titles.get(member.team_role_id)) ??
          (member.role_title === 'lead' ? null : member.role_title),
        isLead: member.is_lead || member.user_id === team.owner_id,
        isOwner: member.user_id === team.owner_id,
        isMe: member.user_id === viewer.id,
      })),
    max: maxOf(team, hackathon),
    roles: inOrder(team.team_roles).map((role) => ({
      id: role.id,
      title: role.title,
      line: role.description,
      slots: role.slots,
      filled: role.filled_count,
      open: isOpen(role),
    })),
    isRecruiting: team.is_recruiting,
    acceptsApplications: accepts(team, hackathon),
    hackathon: hackathon ? { id: hackathon.id, title: hackathon.title, registered: true } : null,
    frozen: isFrozen(hackathon?.status),
    me,
    application: me === 'none' ? mine : null,
    pendingCount: count ?? 0,
    works:
      me === 'none'
        ? await shownWorks(supabase, team)
        : team.works
            .toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
            .map(({ id: workId, title }) => ({ id: workId, title })),
    applications: leads ? await waiting(supabase, team, hackathon, locale, now) : [],
  }
}
