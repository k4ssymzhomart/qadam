// Reads for the volunteering screens (P3 §5.7). RLS decides which rows come back; dates and numbers leave here as text
// in the reader's language. Nothing here names a student organiser, and `created_by` never leaves the server (N9).
import 'server-only'
import { cache } from 'react'
import type { ActivityDay } from '@/components/ui/activity-strip'
import type { Category } from '@/config/categories'
import type { Locale } from '@/i18n/locales'
import { almatyDayStart, almatyWeekRange } from '@/lib/almaty'
import type { Viewer } from '@/lib/auth/viewer'
import {
  capitalizeFirst,
  formatCardDateTime,
  formatDate,
  formatNumber,
  formatOverline,
  formatShortDate,
  formatTime,
  formatWeekdayShort,
  toAlmatyLocal,
} from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import type { FeedFilters } from './feed-filters'
import { applyFeedFilters } from './feed-query'
import { deriveJoinState, toEventCardViewer, type JoinMine } from './join-state'
import { organiserLine } from './organiser-line'
import { findOverlap, type TimeSlot } from './overlap'
import type { ActionFormValues, ProposalFormValues } from './schemas'
import type {
  EventCardInitiative,
  EventCardItem,
  InitiativeFormat,
  InitiativeStatus,
  InitiativeVisibility,
  JoinState,
  OrganiserLine,
  PartnerOption,
  PersonOption,
  ProposalTerms,
} from './types'

type Client = Awaited<ReturnType<typeof createClient>>
type FeedView = Database['public']['Views']['initiative_feed']['Row']
type SchoolName = { name_ru: string; name_kk: string | null; name_en: string | null }

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** What PostgREST returns at most in one answer (`max_rows`). */
const LIST = 1000

const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}
/** Everything, page after page until one is short; the query needs an order without ties, or people get lost between two. */
async function everyRow<T>(
  scope: string,
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + LIST - 1)
    check(scope, error)
    rows.push(...data!)
    if (data!.length < LIST) return rows
  }
}
const named = (row: SchoolName, locale: Locale) => row[`name_${locale}`] ?? row.name_ru
const isoDay = (d: Date) => toAlmatyLocal(d).slice(0, 10)
/** «10:00–13:00» */
const timeRange = (row: { starts_at: string; ends_at: string }, locale: Locale) =>
  `${formatTime(row.starts_at, locale)}–${formatTime(row.ends_at, locale)}`

// Cards ------------------------------------------------------------------------------------------------------

type CardRow = Pick<
  FeedView,
  | 'id'
  | 'title'
  | 'category'
  | 'format'
  | 'starts_at'
  | 'hours_awarded'
  | 'capacity'
  | 'registered_count'
  | 'waitlist_enabled'
  | 'grade_min'
  | 'grade_max'
  | 'organized_by_school'
  | 'proposed_by_student'
  | 'curator_label'
  | 'organizer_label'
> & { schools: SchoolName | null }
type StateRow = Pick<
  FeedView,
  | 'school_id'
  | 'status'
  | 'starts_at'
  | 'ends_at'
  | 'signup_deadline'
  | 'capacity'
  | 'registered_count'
  | 'waitlist_enabled'
  | 'grade_min'
  | 'grade_max'
>
type FeedRow = CardRow & StateRow & Pick<FeedView, 'my_signup_status' | 'my_confirmed_at' | 'my_waitlist_position'>

const CARD = `id, school_id, title, category, format, status, starts_at, ends_at, signup_deadline, hours_awarded,
  capacity, registered_count, waitlist_enabled, grade_min, grade_max, organized_by_school, proposed_by_student,
  curator_label, organizer_label, schools(name_ru, name_kk, name_en)` as const
const FEED = `${CARD}, my_signup_status, my_confirmed_at, my_waitlist_position` as const

const organiserOf = (row: CardRow, locale: Locale): OrganiserLine =>
  organiserLine({
    organizedBySchool: row.organized_by_school,
    schoolName: row.schools && named(row.schools, locale),
    proposedByStudent: row.proposed_by_student,
    curatorLabel: row.curator_label,
    organizerLabel: row.organizer_label,
  })

const hoursLabel = (hours: number | null, locale: Locale) => (hours ? formatNumber(hours, locale) : null)

function toCard(row: CardRow, locale: Locale, now: Date): EventCardInitiative {
  // «19 дек.» · «19 жел.» · "19 Dec"
  const [day = '', month = ''] = formatShortDate(row.starts_at, locale).split(/\s/)
  return {
    id: row.id,
    href: `/volunteer/${row.id}`,
    title: row.title,
    category: row.category as Category, // initiatives_category_ck
    format: row.format,
    dateLabel: formatCardDateTime(row.starts_at, locale),
    day,
    month,
    timeLabel: formatTime(row.starts_at, locale),
    isToday: isoDay(new Date(row.starts_at)) === isoDay(now),
    hoursLabel: hoursLabel(row.hours_awarded, locale),
    capacity: row.capacity,
    taken: row.registered_count,
    waitlistEnabled: row.waitlist_enabled,
    organiser: organiserOf(row, locale),
    gradeMin: row.grade_min,
    gradeMax: row.grade_max,
  }
}

function stateOf(row: StateRow, mine: JoinMine, viewer: Viewer, now: Date, own = false): JoinState {
  const state = deriveJoinState({
    initiative: {
      status: row.status,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      signupDeadline: row.signup_deadline,
      capacity: row.capacity,
      registeredCount: row.registered_count,
      waitlistEnabled: row.waitlist_enabled,
      gradeMin: row.grade_min,
      gradeMax: row.grade_max,
      own,
    },
    mine,
    viewer: { isMember: viewer.isStudentMember, grade: viewer.grade },
    now,
  })
  // A public action of another school can be read, but only its own students can join.
  const joinable = ['open', 'waitlist', 'full', 'unconfirmed', 'ineligible'].includes(state)
  return joinable && row.school_id !== viewer.schoolId ? 'closed' : state
}
const mineOf = (row: FeedRow): JoinMine =>
  row.my_signup_status && { status: row.my_signup_status, confirmedAt: row.my_confirmed_at }

type Context = { viewer: Viewer; locale: Locale; now: Date }
const toItem = (row: FeedRow, { viewer, locale, now }: Context, booked: Slot[] = []): EventCardItem => ({
  initiative: toCard(row, locale, now),
  viewer: toEventCardViewer(stateOf(row, mineOf(row), viewer, now)),
  waitlistPosition: row.my_waitlist_position,
  overlapTitle: findOverlap(slot(row), booked)?.title ?? null,
})

/** What an action takes of the student's time */
type Slot = TimeSlot & { title: string }
const slot = (row: Pick<FeedRow, 'id' | 'title' | 'starts_at' | 'ends_at'>): Slot => ({
  id: row.id,
  title: row.title,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
})
/** The student's registrations, for the question before joining another action at the same time */
const bookedOf = (mine: FeedRow[], viewer: Viewer, now: Date) =>
  mine.filter((row) => stateOf(row, mineOf(row), viewer, now) === 'registered').map(slot)

// The feed ---------------------------------------------------------------------------------------------------

export type FeedGroup = { key: 'today' | 'week' | 'later'; items: EventCardItem[] }
export type Feed = {
  /** Only groups with cards */
  groups: FeedGroup[]
  shown: number
  /** Everything that matches; «Показать ещё» while `shown < total` */
  total: number
}

/** Students join actions of their own school only, so the feed holds no others. */
const ownSchool = (viewer: Viewer) => viewer.schoolId ?? '00000000-0000-0000-0000-000000000000'

/** «Все». Inside each group the student's interests come first (US-VOL-02), so every group is a query of its own. */
export async function getFeed(filters: FeedFilters, viewer: Viewer, locale: Locale, now = new Date()): Promise<Feed> {
  const supabase = await createClient()
  const tomorrow = new Date(almatyDayStart(now).getTime() + DAY)
  const monday = almatyWeekRange(now).to
  const spans = [
    { key: 'today', from: null, to: tomorrow }, // what has started already belongs here as well
    { key: 'week', from: tomorrow, to: monday },
    { key: 'later', from: monday, to: null },
  ] as const
  const [mine, ...parts] = await Promise.all([
    viewer.isStudentMember ? mySignups(supabase) : [],
    ...spans.map(async ({ key, from, to }) => {
      let query = applyFeedFilters(
        supabase.from('initiative_feed').select(FEED, { count: 'exact' }).eq('school_id', ownSchool(viewer)),
        filters,
        now,
      )
      if (from) query = query.gte('starts_at', from.toISOString())
      if (to) query = query.lt('starts_at', to.toISOString())
      const { data, count, error } = await query
        .order('matches_interests', { ascending: false, nullsFirst: false })
        .order('starts_at')
        .order('id')
        .limit(filters.n)
      check('feed', error)
      return { key, rows: data!, count: count ?? 0 }
    }),
  ])
  const booked = bookedOf(mine, viewer, now)
  const groups: FeedGroup[] = []
  let shown = 0
  for (const { key, rows } of parts) {
    const items = rows.slice(0, filters.n - shown).map((row) => toItem(row, { viewer, locale, now }, booked))
    if (items.length > 0) groups.push({ key, items })
    shown += items.length
  }
  return { groups, shown, total: parts.reduce((sum, part) => sum + part.count, 0) }
}

/** «Показать {n}» */
export async function countFeed(filters: FeedFilters, viewer: Viewer, now = new Date()): Promise<number> {
  const supabase = await createClient()
  const { count, error } = await applyFeedFilters(
    supabase.from('initiative_feed').select('id', { count: 'exact', head: true }).eq('school_id', ownSchool(viewer)),
    filters,
    now,
  )
  check('feed count', error)
  return count ?? 0
}

/** My sign-ups, the latest action first. */
async function mySignups(supabase: Client): Promise<FeedRow[]> {
  const { data, error } = await supabase
    .from('initiative_feed')
    .select(FEED)
    .not('my_signup_status', 'is', null)
    .order('starts_at', { ascending: false })
    .limit(LIST)
  check('my signups', error)
  return data!
}
const byStart = (a: { starts_at: string }, b: { starts_at: string }) =>
  Date.parse(a.starts_at) - Date.parse(b.starts_at)

export type MyInitiatives = {
  proposals: Proposal[]
  /** Registered and waitlisted, and what the organiser cancelled before it began */
  soon: EventCardItem[]
  awaiting: EventCardItem[]
  past: EventCardItem[]
}

/** «Мои» */
export async function getMine(viewer: Viewer, locale: Locale, now = new Date()): Promise<MyInitiatives> {
  const supabase = await createClient()
  const [rows, proposals] = await Promise.all([mySignups(supabase), getMyProposals(viewer, locale, now)])
  const context = { viewer, locale, now }
  const pick = (states: JoinState[], more: (row: FeedRow) => boolean = () => true) =>
    rows.filter((row) => states.includes(stateOf(row, mineOf(row), viewer, now)) && more(row))
  return {
    proposals,
    soon: pick(
      ['registered', 'waitlisted', 'cancelled'],
      (row) => row.status !== 'cancelled' || Date.parse(row.starts_at) > now.getTime(),
    )
      .sort(byStart)
      .map((row) => toItem(row, context)),
    awaiting: pick(['pending']).map((row) => toItem(row, context)),
    // Without a place in the list there was nothing to take part in.
    past: pick(['confirmed', 'past'], (row) => !['cancelled', 'waitlisted'].includes(row.my_signup_status!)).map(
      (row) => toItem(row, context),
    ),
  }
}

// My proposals -----------------------------------------------------------------------------------------------

export type Proposal = {
  item: EventCardItem
  status: 'draft' | 'pending_approval'
  /** Why a teacher returned it; null for a draft that was never sent */
  returnReason: string | null
}

type ReasonKind = 'initiative.returned' | 'initiative.cancelled'
/** The latest reason per action. Reasons live in the reader's own notifications: RLS shows nobody else's. */
async function reasons(supabase: Client, kind: ReasonKind, ids: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>()
  if (ids.length === 0) return found
  const { data, error } = await supabase
    .from('notifications')
    .select('payload')
    .eq('kind', kind)
    .in('payload->>initiative_id', ids)
    .order('created_at', { ascending: false })
    .limit(LIST)
  check('reasons', error)
  for (const { payload } of data!) {
    const { initiative_id: id, reason } = (payload ?? {}) as Record<string, unknown>
    if (typeof id === 'string' && typeof reason === 'string' && !found.has(id)) found.set(id, reason)
  }
  return found
}

/** My drafts and what waits for a teacher, the next one first. */
export async function getMyProposals(viewer: Viewer, locale: Locale, now = new Date()): Promise<Proposal[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('initiatives')
    .select(CARD)
    .eq('created_by', viewer.id)
    .eq('proposed_by_student', true)
    .in('status', ['draft', 'pending_approval'])
    .order('starts_at')
    .limit(LIST)
  check('proposals', error)
  const drafts = data!.filter((row) => row.status === 'draft').map((row) => row.id)
  const returned = await reasons(supabase, 'initiative.returned', drafts)
  return data!.map((row) => ({
    item: {
      initiative: toCard(row, locale, now),
      viewer: toEventCardViewer(stateOf(row, null, viewer, now, true)),
      waitlistPosition: null,
    },
    status: row.status as Proposal['status'], // filtered above
    returnReason: returned.get(row.id) ?? null,
  }))
}

/** From my latest `initiative.returned` notification */
export async function getReturnReason(id: string): Promise<string | null> {
  return (await reasons(await createClient(), 'initiative.returned', [id])).get(id) ?? null
}

// One action ------------------------------------------------------------------------------------------------

async function partnerNames(supabase: Client, ids: string[], locale: Locale): Promise<string[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('partners')
    .select('name_ru, name_kk, name_en')
    .in('id', ids)
    .eq('is_active', true)
    .order('sort_order')
  check('partner names', error)
  return data!.map((p) => named(p, locale))
}

export type InitiativeDetail = {
  id: string
  title: string
  description: string | null
  category: Category
  format: InitiativeFormat
  status: InitiativeStatus
  state: JoinState
  /** I have proposed or created it: nobody reports their own action (P4-S20) */
  mine: boolean
  /** «Суббота, 19 декабря» */
  dateLabel: string
  /** «10:00–13:00» */
  timeLabel: string
  /** For the calendar file */
  startsAt: string
  endsAt: string
  location: string | null
  /** Only for registered participants and the school (P3-S24) */
  onlineUrl: string | null
  hoursLabel: string | null
  capacity: number | null
  taken: number
  waitlistEnabled: boolean
  organiser: OrganiserLine
  /** «Куратор: {name}»; null when nobody may be named */
  curator: string | null
  partners: string[]
  gradeMin: number | null
  gradeMax: number | null
  /** «Место в очереди: {n}»; before joining a full action, the place this student would get */
  queue: number | null
  /** The action has not begun: «Отменить запись» is possible */
  canLeave: boolean
  /** My other action at the same time */
  overlap: string | null
  /** Booked for me, once confirmed */
  myHoursLabel: string | null
  certificateCode: string | null
  /** Why it was cancelled or returned, when I was told */
  reason: string | null
}

/** null when the action does not exist for this viewer. */
export async function getInitiativeDetail(
  id: string,
  viewer: Viewer,
  locale: Locale,
  now = new Date(),
): Promise<InitiativeDetail | null> {
  const supabase = await createClient()
  const [base, feed, signup, link] = await Promise.all([
    supabase
      .from('initiatives')
      .select(`${CARD}, description, location, waitlist_count, partner_ids, created_by`)
      .eq('id', id)
      .maybeSingle(),
    supabase.from('initiative_feed').select('my_waitlist_position').eq('id', id).maybeSingle(),
    supabase
      .from('initiative_signups')
      .select('id, status, confirmed_at')
      .eq('initiative_id', id)
      .eq('user_id', viewer.id)
      .maybeSingle(),
    // The database decides who gets the meeting link: participants, the proposer, staff (P3-S24)
    supabase.rpc('initiative_link', { p_initiative_id: id }),
  ])
  check('initiative', base.error ?? feed.error ?? signup.error ?? link.error)
  const row = base.data
  if (!row) return null

  const mine = signup.data && { status: signup.data.status, confirmedAt: signup.data.confirmed_at }
  const own = row.proposed_by_student && row.created_by === viewer.id
  const state = stateOf(row, mine, viewer, now, own)
  const [certificate, details, partners, taken, told] = await Promise.all([
    state === 'confirmed'
      ? supabase
          .from('certificates')
          .select('code')
          .eq('signup_id', signup.data!.id)
          .eq('recipient_id', viewer.id)
          .eq('status', 'issued')
          .maybeSingle()
      : { data: null, error: null },
    // The hours of a person are in no select: the list of the coordinators must not show them (N8)
    state === 'confirmed'
      ? supabase.rpc('signup_details', { p_initiative_id: id })
      : { data: [] as { signup_id: string; hours: number | null }[], error: null },
    partnerNames(supabase, row.partner_ids, locale),
    state === 'open' || state === 'waitlist' ? mySignups(supabase) : [],
    state === 'cancelled' || state === 'ownDraft'
      ? reasons(supabase, state === 'cancelled' ? 'initiative.cancelled' : 'initiative.returned', [id])
      : null,
  ])
  check('initiative extras', certificate.error ?? details.error)
  const myHours = details.data!.find((s) => s.signup_id === signup.data?.id)?.hours ?? null

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category as Category,
    format: row.format,
    status: row.status,
    state,
    mine: row.created_by === viewer.id,
    dateLabel: formatOverline(row.starts_at, locale),
    timeLabel: timeRange(row, locale),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    location: row.location,
    onlineUrl: link.data,
    hoursLabel: hoursLabel(row.hours_awarded, locale),
    capacity: row.capacity,
    taken: row.registered_count,
    waitlistEnabled: row.waitlist_enabled,
    organiser: organiserOf(row, locale),
    curator: row.curator_label ?? (row.proposed_by_student ? null : row.organizer_label),
    partners,
    gradeMin: row.grade_min,
    gradeMax: row.grade_max,
    queue: state === 'waitlist' ? row.waitlist_count + 1 : (feed.data?.my_waitlist_position ?? null),
    canLeave: (state === 'registered' || state === 'waitlisted') && Date.parse(row.starts_at) > now.getTime(),
    overlap: findOverlap(slot(row), bookedOf(taken, viewer, now))?.title ?? null,
    myHoursLabel: state === 'confirmed' ? hoursLabel(myHours, locale) : null,
    certificateCode: certificate.data?.code ?? null,
    reason: told?.get(id) ?? null,
  }
}

// Home -------------------------------------------------------------------------------------------------------

export type HomeLists = {
  /** «Ближайшее», at most 3 */
  soon: EventCardItem[]
  /** «Для тебя», at most 3; empty: the section hides */
  forYou: EventCardItem[]
  week: {
    days: ActivityDay[]
    /** ISO date, for the ring around today */
    today: string
    /** «На этой неделе: {n}»: days with an action of mine */
    count: number
  }
  /** For `findEventSoon()`, the rule of the pill */
  registered: { title: string; category: Category; status: 'registered'; startsAt: string; endsAt: string }[]
  hasSignups: boolean
}

export async function getHomeLists(viewer: Viewer, locale: Locale, now = new Date()): Promise<HomeLists> {
  const supabase = await createClient()
  const [mine, matches] = await Promise.all([
    mySignups(supabase),
    supabase
      .from('initiative_feed')
      .select(FEED)
      .eq('school_id', ownSchool(viewer))
      .eq('status', 'published')
      .eq('matches_interests', true)
      .gt('starts_at', now.toISOString())
      .or('my_signup_status.is.null,my_signup_status.eq.cancelled')
      .order('starts_at')
      // More than three, because some of them may be full or for other grades.
      .limit(30),
  ])
  check('for you', matches.error)

  const context = { viewer, locale, now }
  const state = (row: FeedRow) => stateOf(row, mineOf(row), viewer, now)
  const upcoming = mine.filter((row) => ['registered', 'waitlisted'].includes(state(row))).sort(byStart)
  const suggested = matches.data!.filter((row) => ['open', 'waitlist', 'unconfirmed'].includes(state(row)))

  const days = weekDays(mine, state, locale, now)
  return {
    soon: upcoming.slice(0, 3).map((row) => toItem(row, context)),
    forYou: suggested.slice(0, 3).map((row) => toItem(row, context, bookedOf(mine, viewer, now))),
    week: { days, today: isoDay(now), count: days.filter((day) => day.state !== 'none').length },
    registered: upcoming
      .filter((row) => state(row) === 'registered')
      .map((row) => ({
        title: row.title,
        category: row.category as Category,
        status: 'registered',
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      })),
    hasSignups: mine.some((row) => row.my_signup_status !== 'cancelled'),
  }
}

/** Monday to Sunday: confirmed, else planned for a place in the list or a mark that waits for the curator. */
function weekDays(mine: FeedRow[], state: (row: FeedRow) => JoinState, locale: Locale, now: Date): ActivityDay[] {
  const monday = almatyWeekRange(now).from.getTime()
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday + i * DAY)
    const date = isoDay(day)
    const states = mine.filter((row) => isoDay(new Date(row.starts_at)) === date).map(state)
    const planned = states.some((s) => s === 'registered' || s === 'pending')
    return {
      date,
      label: capitalizeFirst(`${formatWeekdayShort(day, locale)}, ${formatDate(day, locale)}`),
      weekday: formatWeekdayShort(day, locale),
      state: states.includes('confirmed') ? 'confirmed' : planned ? 'planned' : 'none',
    }
  })
}

// The school ------------------------------------------------------------------------------------------------

export type TeacherInitiative = {
  id: string
  href: string
  title: string
  category: Category
  status: InitiativeStatus
  /** «сб, 19 дек., 10:00» */
  dateLabel: string
  registered: number
  capacity: number | null
  waiting: number
  ended: boolean
  signupClosed: boolean
  /** Marked participants who wait for «Подтвердить список» */
  toConfirm: number
}
export type PendingProposal = TeacherInitiative &
  ProposalTerms & {
    location: string | null
    format: InitiativeFormat
  }
export type TeacherInitiatives = {
  mine: TeacherInitiative[]
  pending: PendingProposal[]
  /** The latest first, as many as were asked for */
  past: TeacherInitiative[]
  pastTotal: number
}

/** Marking and confirming end 14 days after the action (Δ3 item 7). */
const LATE = 14 * DAY

/** What this teacher curates; for the school_admin and the admin everything. Proposals are for every verified teacher. */
export async function getTeacherInitiatives(
  viewer: Viewer,
  locale: Locale,
  /** How many of the past ones, see `parsePast` */
  shownPast: number,
  now = new Date(),
): Promise<TeacherInitiatives> {
  if (!viewer.isStaff && !viewer.isAdmin) return { mine: [], pending: [], past: [], pastTotal: 0 }
  const supabase = await createClient()
  let query = supabase
    .from('initiatives')
    .select(
      `id, title, category, status, format, starts_at, ends_at, signup_deadline, location, registered_count, waitlist_count, capacity,
       off_campus, adult_on_site, updated_at`,
    )
    // A student's own draft is nobody else's business until it is sent.
    .or('proposed_by_student.is.false,status.neq.draft')
  if (!viewer.isAdmin) query = query.eq('school_id', viewer.schoolId!)
  if (!viewer.isSchoolAdmin && !viewer.isAdmin)
    query = query.or(`created_by.eq.${viewer.id},approved_by.eq.${viewer.id},status.eq.pending_approval`)
  const { data, error } = await query.order('starts_at', { ascending: false }).limit(LIST)
  check('school initiatives', error)

  const ended = (row: { ends_at: string }) => Date.parse(row.ends_at) <= now.getTime()
  const waiting = new Map<string, number>()
  if (data!.some((row) => row.status === 'published' && ended(row))) {
    const marked = await supabase
      .from('initiative_signups')
      .select('initiative_id, initiatives!inner(status)')
      .eq('status', 'attended')
      .is('confirmed_at', null)
      .eq('initiatives.status', 'published')
      .limit(LIST)
    check('unconfirmed', marked.error)
    for (const { initiative_id: id } of marked.data!) waiting.set(id, (waiting.get(id) ?? 0) + 1)
  }

  const toRow = (row: (typeof data & {})[number]): TeacherInitiative => ({
    id: row.id,
    href: `/teacher/initiatives/${row.id}`,
    title: row.title,
    category: row.category as Category,
    status: row.status,
    dateLabel: formatCardDateTime(row.starts_at, locale),
    registered: row.registered_count,
    capacity: row.capacity,
    waiting: row.waitlist_count,
    ended: ended(row),
    signupClosed: now.getTime() >= Date.parse(row.signup_deadline ?? row.starts_at),
    toConfirm: ended(row) ? (waiting.get(row.id) ?? 0) : 0,
  })
  const isPast = (row: { status: InitiativeStatus; id: string; ends_at: string }) =>
    row.status === 'completed' ||
    row.status === 'cancelled' ||
    (row.status === 'published' && now.getTime() > Date.parse(row.ends_at) + LATE && !waiting.has(row.id))
  const past = data!.filter(isPast)
  return {
    mine: data!
      .filter((row) => row.status !== 'pending_approval' && !isPast(row))
      .sort(byStart)
      .map(toRow),
    pending: data!
      .filter((row) => row.status === 'pending_approval')
      .sort(byStart)
      .map((row) => ({
        ...toRow(row),
        ...termsOf(row, now),
        location: row.location,
        format: row.format,
      })),
    past: past.slice(0, shownPast).map(toRow),
    pastTotal: past.length,
  }
}

type TermsRow = Pick<
  Database['public']['Tables']['initiatives']['Row'],
  'id' | 'updated_at' | 'starts_at' | 'ends_at' | 'off_campus' | 'format' | 'adult_on_site'
>
const termsOf = (row: TermsRow, now: Date): ProposalTerms => ({
  id: row.id,
  version: row.updated_at,
  durationHours: hoursBetween(row),
  needsAdult: row.off_campus && row.format !== 'online',
  adultOnSite: row.adult_on_site,
  passed: Date.parse(row.starts_at) <= now.getTime(),
})

/** In steps of half an hour, as the forms count */
const hoursBetween = (row: { starts_at: string; ends_at: string }) =>
  Math.round(((Date.parse(row.ends_at) - Date.parse(row.starts_at)) / HOUR) * 2) / 2

/** All that a teacher answers for with «Одобрить». Who proposed it stays «ученик», for the school as well (N9). */
export type ProposalReview = ProposalTerms & {
  title: string
  status: 'pending_approval' | 'draft'
  /** «Суббота, 19 декабря» */
  dateLabel: string
  /** «10:00–13:00» */
  timeLabel: string
  proposedByStudent: boolean
  description: string | null
  format: InitiativeFormat
  location: string | null
  offCampus: boolean
  onlineUrl: string | null
  capacity: number | null
  gradeMin: number | null
  gradeMax: number | null
  visibility: InitiativeVisibility
  category: Category
  waitlistEnabled: boolean
  partners: string[]
}

/** For the staff of the school: an action that waits for a decision, or a draft a student is working on; else null. */
export async function getProposal(
  id: string,
  viewer: Viewer,
  locale: Locale,
  now = new Date(),
): Promise<ProposalReview | null> {
  if (!viewer.isStaff && !viewer.isAdmin) return null
  const supabase = await createClient()
  const [{ data: row, error }, link] = await Promise.all([
    supabase
      .from('initiatives')
      .select(
        `id, title, status, starts_at, ends_at, updated_at, proposed_by_student, description, format, location, off_campus,
         adult_on_site, capacity, waitlist_enabled, grade_min, grade_max, visibility, category, partner_ids`,
      )
      .eq('id', id)
      .maybeSingle(),
    supabase.rpc('initiative_link', { p_initiative_id: id }),
  ])
  check('proposal', error ?? link.error)
  if (!row || !(row.status === 'pending_approval' || (row.status === 'draft' && row.proposed_by_student))) return null
  return {
    ...termsOf(row, now),
    title: row.title,
    status: row.status,
    dateLabel: formatOverline(row.starts_at, locale),
    timeLabel: timeRange(row, locale),
    proposedByStudent: row.proposed_by_student,
    description: row.description,
    format: row.format,
    location: row.location,
    offCampus: row.off_campus,
    onlineUrl: link.data,
    capacity: row.capacity,
    gradeMin: row.grade_min,
    gradeMax: row.grade_max,
    visibility: row.visibility,
    category: row.category as Category,
    waitlistEnabled: row.waitlist_enabled,
    partners: await partnerNames(supabase, row.partner_ids, locale),
  }
}

// Pickers ----------------------------------------------------------------------------------------------------

/**
 * Verified students for the coordinator and walk-in pickers. Legal names are for the staff of the school (N6); a student
 * with a live grant gets the display names every member of the school may see.
 */
export async function getSchoolStudents(
  viewer: Viewer,
  locale: Locale,
  /** Only an admin may name another one */
  schoolId: string | null = viewer.schoolId,
): Promise<PersonOption[]> {
  const school = viewer.isAdmin ? schoolId : viewer.schoolId
  if (!school) return []
  const supabase = await createClient()
  if (!viewer.isStaff && !viewer.isAdmin) {
    if (!viewer.liveGrants.some((g) => g.scope !== 'campaign')) return []
    const classmates = await everyRow('school students', (from, to) =>
      supabase
        .from('profiles')
        .select('id, display_name, grade')
        .eq('school_id', school)
        .eq('role', 'student')
        .not('school_verified_at', 'is', null)
        .neq('id', viewer.id) // nobody marks themselves
        .order('display_name')
        .order('id')
        .range(from, to),
    )
    return classmates.map((p) => ({
      id: p.id,
      name: p.display_name,
      meta: p.grade ? formatGrade(p.grade, locale) : null,
    }))
  }
  const students = await everyRow('school students', (from, to) =>
    supabase
      .from('profile_private')
      .select('user_id, first_name, last_name, profiles!profile_private_user_id_fkey!inner(display_name, grade)')
      .eq('profiles.school_id', school)
      .eq('profiles.role', 'student')
      .not('profiles.school_verified_at', 'is', null)
      .order('last_name')
      .order('first_name')
      .order('user_id')
      .range(from, to),
  )
  return students.map(({ user_id, first_name, last_name, profiles: p }) => ({
    id: user_id,
    name: [first_name, last_name].filter(Boolean).join(' ') || p.display_name,
    meta: p.grade ? formatGrade(p.grade, locale) : null,
  }))
}

/** «Куратор (необязательно)»: the verified teachers of my school, by the names they show. */
export async function getCurators(viewer: Viewer): Promise<PersonOption[]> {
  if (!viewer.schoolId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, staff_title')
    .eq('school_id', viewer.schoolId)
    .in('role', ['teacher', 'school_admin'])
    .eq('teacher_status', 'verified')
    .order('display_name')
    .limit(LIST)
  check('curators', error)
  return data!.map((p) => ({ id: p.id, name: p.display_name, meta: p.staff_title }))
}

export async function getPartners(locale: Locale): Promise<PartnerOption[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('partners')
    .select('id, name_ru, name_kk, name_en')
    .eq('is_active', true)
    .order('sort_order')
    .limit(LIST)
  check('partners', error)
  return data!.map((p) => ({ id: p.id, name: named(p, locale) }))
}

// The form ---------------------------------------------------------------------------------------------------

export type InitiativeFormStart = {
  id: string
  status: InitiativeStatus
  /** `updated_at`, see `ProposalTerms` */
  version: string
  /** Capacity may not go below it, and a change of time or place reaches these people */
  registered: number
  values: ActionFormValues & ProposalFormValues
}

/**
 * The values of an action for `?edit=`, `?mode=edit` and `?from=`. null when this viewer may not use it: a student has
 * only their own proposals, a teacher the actions of the school (a public one of another school keeps its link).
 */
export const getInitiativeForm = cache(
  async (id: string, viewer: Viewer, purpose: 'edit' | 'repeat'): Promise<InitiativeFormStart | null> => {
    const supabase = await createClient()
    const [{ data: row, error }, link] = await Promise.all([
      supabase
        .from('initiatives')
        .select(
          `id, school_id, status, title, description, category, format, starts_at, ends_at, location, off_campus,
       adult_on_site, capacity, registered_count, waitlist_enabled, grade_min, grade_max, visibility, partner_ids,
       preferred_curator_id, organized_by_school, proposed_by_student, created_by, approved_by, updated_at`,
        )
        .eq('id', id)
        .maybeSingle(),
      supabase.rpc('initiative_link', { p_initiative_id: id }),
    ])
    check('initiative form', error ?? link.error)
    if (!row) return null

    const owner = row.created_by === viewer.id
    const ofSchool = viewer.isAdmin || (viewer.isStaff && row.school_id === viewer.schoolId)
    const curates = ofSchool && (owner || row.approved_by === viewer.id || viewer.isSchoolAdmin || viewer.isAdmin)
    const unsent = row.status === 'draft' && row.proposed_by_student // still the student's own: nobody else opens it
    const allowed = {
      repeat: ofSchool && !unsent,
      edit:
        viewer.role === 'student'
          ? owner && (row.status === 'draft' || row.status === 'pending_approval')
          : row.status === 'pending_approval'
            ? ofSchool
            : curates && (row.status === 'published' || (row.status === 'draft' && !unsent)),
    }[purpose]
    if (!allowed) return null

    const repeat = purpose === 'repeat'
    const [date = '', startTime = ''] = toAlmatyLocal(row.starts_at).split('T')
    return {
      id: row.id,
      status: row.status,
      version: row.updated_at,
      registered: repeat ? 0 : row.registered_count,
      values: {
        title: row.title,
        description: row.description ?? '',
        category: row.category as Category,
        format: row.format,
        // The same action again needs a new day.
        date: repeat ? '' : date,
        startTime,
        durationHours: Math.min(Math.max(hoursBetween(row), 0.5), 12),
        location: row.location ?? '',
        onlineUrl: link.data ?? '',
        offCampus: row.off_campus,
        adultOnSite: repeat ? false : row.adult_on_site,
        capacity: row.capacity,
        waitlistEnabled: row.waitlist_enabled,
        gradeMin: row.grade_min,
        gradeMax: row.grade_max,
        visibility: row.visibility === 'public' ? 'public' : 'school',
        partnerId: row.partner_ids[0] ?? null,
        preferredCuratorId: row.preferred_curator_id,
        coordinatorIds: [],
        organizedBySchool: row.organized_by_school,
      },
    }
  },
)
