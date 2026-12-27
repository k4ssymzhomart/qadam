// The showcase (P4-S17…S19): what anybody sees without an account. The four `showcase_*` functions decide what is public and
// how an author is called; only names and seals of partners come from their table. The client is that of the visitor, for a
// guest the anonymous one, also when it signs the pictures.
import 'server-only'
import { cache } from 'react'
import type { Category } from '@/config/categories'
import { shownStatus } from '@/features/hackathons/state'
import type { HackathonStatus, PartnerItem } from '@/features/hackathons/types'
import { deriveJoinState } from '@/features/volunteer/join-state'
import { organiserLine } from '@/features/volunteer/organiser-line'
import type { InitiativeFormat, InitiativeStatus, OrganiserLine } from '@/features/volunteer/types'
import {
  check,
  readContent,
  readRows,
  schoolName,
  toWorkCards,
  type Client,
  type PublicSchool,
  type StoredWork,
} from '@/features/works/queries'
import type { PublicWork, WorkCardItem, WorkType } from '@/features/works/types'
import type { Locale } from '@/i18n/locales'
import {
  formatCardDateTime,
  formatDateRange,
  formatNumber,
  formatOverline,
  formatShortDate,
  formatShortDateTime,
  formatTime,
  toAlmatyLocal,
} from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { EXPLORE_PAGE, exploreQuery, type ExploreState } from './state'
import type { PublicHackathonCard, PublicInitiative, PublicInitiativeCard, Showcase, ShowcaseList } from './types'

/** «Все» shows the first few of each kind; a chip lists its kind page by page, and nothing else is read. */
const OVERVIEW = { works: 6, initiatives: 3, hackathons: 3 } as const
const NOTHING = { items: [], more: false }

// Works ------------------------------------------------------------------------------------------------------

async function publicWorks(
  supabase: Client,
  p_query: string | undefined,
  p_type: WorkType | undefined,
  count: number,
  locale: Locale,
): Promise<ShowcaseList<WorkCardItem>> {
  const rows = await readRows('explore.works', count, (range) =>
    supabase.rpc('showcase_works', { p_query, p_type, ...range }),
  )
  return {
    items: await toWorkCards(supabase, rows.slice(0, count), locale, (row) => ({
      href: `/explore/works/${row.id}`,
      author: row.author_label,
      status: null,
      meta: row.reviewed_at && formatShortDate(row.reviewed_at, locale),
      wanted: null,
    })),
    more: rows.length > count,
  }
}

/** null when guests may not see it: not reviewed (any more), for the school only, or hidden. */
export const getPublicWork = cache(async (id: string, locale: Locale): Promise<PublicWork | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('showcase_work', { p_work_id: id })
  check('explore.work', error)
  const work = data as (StoredWork & { school: PublicSchool }) | null
  return work && { ...(await readContent(supabase, work, locale)), school: schoolName(work.school, locale) }
})

// Actions ----------------------------------------------------------------------------------------------------

/** What both functions say about an action. The generated types do not know what can be empty. */
type ActionRow = {
  id: string
  title: string
  category: string
  format: InitiativeFormat
  status: InitiativeStatus
  starts_at: string
  ends_at: string
  capacity: number | null
  registered_count: number
  organized_by_school: boolean
  organizer_label: string | null
  curator_label: string | null
  school: unknown
}

const isOver = (row: ActionRow, now: Date) => row.status === 'completed' || now.getTime() >= Date.parse(row.ends_at)
/** Of an action that a student has proposed, the database gives only the curator (Δ3). */
const organiserOf = (row: ActionRow, locale: Locale): OrganiserLine =>
  organiserLine({
    organizedBySchool: row.organized_by_school,
    schoolName: schoolName(row.school as PublicSchool, locale),
    proposedByStudent: row.organizer_label === null && row.curator_label !== null,
    curatorLabel: row.curator_label,
    organizerLabel: row.organizer_label,
  })

function toActionCard(row: ActionRow, locale: Locale, now: Date): PublicInitiativeCard {
  // «19 дек.» · «19 жел.» · "19 Dec"
  const [day = '', month = ''] = formatShortDate(row.starts_at, locale).split(/\s/)
  return {
    id: row.id,
    href: `/explore/initiatives/${row.id}`,
    title: row.title,
    category: row.category as Category, // initiatives_category_ck
    format: row.format,
    dateLabel: formatCardDateTime(row.starts_at, locale),
    day,
    month,
    timeLabel: formatTime(row.starts_at, locale),
    isToday: toAlmatyLocal(row.starts_at).slice(0, 10) === toAlmatyLocal(now).slice(0, 10),
    hoursLabel: null,
    capacity: row.capacity,
    taken: row.registered_count,
    waitlistEnabled: false,
    organiser: organiserOf(row, locale),
    gradeMin: null,
    gradeMax: null,
    over: isOver(row, now),
  }
}

async function publicActions(
  supabase: Client,
  p_query: string | undefined,
  count: number,
  locale: Locale,
  now: Date,
): Promise<ShowcaseList<PublicInitiativeCard>> {
  const read = (wanted: number) =>
    readRows<ActionRow>('explore.initiatives', wanted, (range) =>
      supabase.rpc('showcase_initiatives', { p_query, ...range }),
    )
  const first = await read(count)
  const ahead = first.filter((row) => !isOver(row, now))
  // The function gives what is over from the oldest on, a visitor looks for the latest: that is known once all is read.
  const all = ahead.length < count && first.length > count ? await read(Infinity) : first
  const rows = [...ahead, ...all.filter((row) => isOver(row, now)).reverse()]
  return { items: rows.slice(0, count).map((row) => toActionCard(row, locale, now)), more: rows.length > count }
}

type ActionDetail = ActionRow & {
  summary: string | null
  description: string | null
  location: string | null
  signup_deadline: string | null
  hours_awarded: number | null
  partners: { slug: string }[]
}

/** null when it is cancelled, for the school only or not published yet. */
export const getPublicInitiative = cache(
  async (id: string, locale: Locale, now: Date = new Date()): Promise<PublicInitiative | null> => {
    const supabase = await createClient()
    const { data, error } = await supabase.rpc('showcase_initiative', { p_initiative_id: id })
    check('explore.initiative', error)
    const row = data as ActionDetail | null
    if (!row) return null
    const partners = await partnersBySlug(
      supabase,
      row.partners.map(({ slug }) => slug),
      locale,
    )
    return {
      id: row.id,
      title: row.title,
      // The form makes the summary from the description; an action that came another way may have only that one line
      description: row.description ?? row.summary,
      category: row.category as Category,
      format: row.format,
      status: row.status,
      // The rules of the signed-in page, asked for somebody who could join
      state: deriveJoinState({
        initiative: {
          status: row.status,
          startsAt: row.starts_at,
          endsAt: row.ends_at,
          signupDeadline: row.signup_deadline,
          capacity: row.capacity,
          registeredCount: row.registered_count,
          waitlistEnabled: false,
          gradeMin: null,
          gradeMax: null,
          own: false,
        },
        mine: null,
        viewer: { isMember: true, grade: null },
        now,
      }),
      mine: false,
      dateLabel: formatOverline(row.starts_at, locale),
      timeLabel: `${formatTime(row.starts_at, locale)}–${formatTime(row.ends_at, locale)}`,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      location: row.location,
      onlineUrl: null,
      hoursLabel: row.hours_awarded ? formatNumber(row.hours_awarded, locale) : null,
      capacity: row.capacity,
      taken: row.registered_count,
      waitlistEnabled: false,
      organiser: organiserOf(row, locale),
      curator: row.curator_label ?? row.organizer_label,
      partners: [...partners.values()].map(({ name }) => name),
      gradeMin: null,
      gradeMax: null,
      queue: null,
      canLeave: false,
      overlap: null,
      myHoursLabel: null,
      certificateCode: null,
      reason: null,
      school: schoolName(row.school as PublicSchool, locale),
      over: isOver(row, now),
    }
  },
)

// Hackathons -------------------------------------------------------------------------------------------------

/** By slug: the functions know a partner only by its Russian name and without the seal. */
async function partnersBySlug(supabase: Client, slugs: string[], locale: Locale): Promise<Map<string, PartnerItem>> {
  if (slugs.length === 0) return new Map()
  const { data, error } = await supabase
    .from('partners')
    .select('slug, name_ru, name_kk, name_en, seal_path')
    .in('slug', slugs)
    .order('sort_order')
  check('explore.partners', error)
  return new Map(
    data!.map((row) => [
      row.slug,
      {
        name: row[`name_${locale}`] ?? row.name_ru,
        sealUrl: row.seal_path && supabase.storage.from('partner-assets').getPublicUrl(row.seal_path).data.publicUrl,
      },
    ]),
  )
}

type HackathonRow = {
  id: string
  title: string
  summary: string | null
  status: HackathonStatus
  starts_at: string
  ends_at: string
  registration_closes_at: string | null
  partner: unknown
  teams_count: number
  min_team_size: number
  max_team_size: number
  /** null until it is finished */
  results: unknown
}

/** All that the function gives: it knows neither pages nor a search. */
async function readHackathons(supabase: Client): Promise<HackathonRow[]> {
  const { data, error } = await supabase.rpc('showcase_hackathons', { p_limit: 50 })
  check('explore.hackathons', error)
  return data!
}

async function toHackathonCards(
  supabase: Client,
  rows: HackathonRow[],
  locale: Locale,
  now: Date,
): Promise<PublicHackathonCard[]> {
  const slugOf = (row: HackathonRow) => (row.partner as { slug: string } | null)?.slug
  const partners = await partnersBySlug(
    supabase,
    [...new Set(rows.map(slugOf).filter((slug) => slug !== undefined))],
    locale,
  )
  return rows.map((row) => {
    const partner = partners.get(slugOf(row) ?? '')
    const closes = row.registration_closes_at
    const open = row.status === 'announced' || row.status === 'registration_open'
    return {
      id: row.id,
      href: `/hackathons/${row.id}`,
      title: row.title,
      summary: row.summary,
      // The function has looked at the window of the registration itself; its end is compared with the clock of the page too.
      status: shownStatus({ status: row.status, registrationOpensAt: null, registrationClosesAt: closes, now }),
      dates: formatDateRange(row.starts_at, row.ends_at, locale),
      teamSize: { min: row.min_team_size, max: row.max_team_size },
      registrationUntil:
        open && closes && Date.parse(closes) > now.getTime() ? formatShortDateTime(closes, locale) : null,
      partners: partner ? [partner] : [],
      teams: row.teams_count,
      results: ((row.results ?? []) as { place: number; team: string }[]).map(({ place, team }) => ({
        rank: place,
        team,
      })),
    }
  })
}

async function publicHackathons(
  supabase: Client,
  query: string | undefined,
  count: number,
  locale: Locale,
  now: Date,
): Promise<ShowcaseList<PublicHackathonCard>> {
  const words = (query ?? '').toLowerCase().split(/\s+/)
  const rows = (await readHackathons(supabase)).filter(({ title }) =>
    words.every((word) => title.toLowerCase().includes(word)),
  )
  return { items: await toHackathonCards(supabase, rows.slice(0, count), locale, now), more: rows.length > count }
}

// The page ---------------------------------------------------------------------------------------------------

export async function getShowcase(state: ExploreState, locale: Locale, now: Date = new Date()): Promise<Showcase> {
  const supabase = await createClient()
  const query = exploreQuery(state) ?? undefined
  const { chip } = state
  const all = chip === 'all'
  const count = (kind: keyof typeof OVERVIEW) => (all ? OVERVIEW[kind] : state.page * EXPLORE_PAGE)
  const type = chip === 'projects' ? 'project' : chip === 'research' ? 'research' : undefined
  const [works, initiatives, hackathons] = await Promise.all([
    all || type || chip === 'works' ? publicWorks(supabase, query, type, count('works'), locale) : NOTHING,
    all || chip === 'volunteering' ? publicActions(supabase, query, count('initiatives'), locale, now) : NOTHING,
    all || chip === 'hackathons' ? publicHackathons(supabase, query, count('hackathons'), locale, now) : NOTHING,
  ])
  return { works, initiatives, hackathons }
}
