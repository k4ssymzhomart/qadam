// What the teacher cabinet reads (P5 §6.2.1–§6.2.3) [F3.4, FLOW3]. RLS decides which rows come back: works of the school
// without drafts, and the lists of the actions that this teacher curates (a school_admin: all of the school). Legal names stay
// on these screens (N6), and nobody's contacts are asked for. Dates, waiting times and names leave the server as text in the
// reader's language.
import 'server-only'
import { getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { getReportQueue } from '@/features/reports/queries'
import { getSchoolStats } from '@/features/stats/queries'
import { check, readContent, type Client, type StoredWork } from '@/features/works/queries'
import { workSubject } from '@/features/works/schemas'
import { timelineFromWork } from '@/features/works/status'
import type { Locale } from '@/i18n/locales'
import { almatyDayRange, almatyToday } from '@/lib/almaty'
import type { Viewer } from '@/lib/auth/viewer'
import { capitalizeFirst, formatShortDate, formatShortDateWithYear, formatTime } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import { everyRow } from './every-row'
import { isCurator, pickPrimary, roundOf, waitingDays } from './inbox'
import { filterReviews } from './queue-filters'
import type {
  InboxRow,
  InboxSection,
  ReviewDecision,
  ReviewQueue,
  ReviewQueueState,
  ReviewRow,
  ReviewWork,
  TeacherInbox,
} from './types'

const HEAD = { count: 'exact', head: true } as const
const LISTED_TOO = { count: 'exact', head: false } as const
type Counted = typeof HEAD | typeof LISTED_TOO
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' · ')

/** The school whose cabinet this is; null for everybody else, and then nothing is asked */
const schoolOf = (viewer: Viewer) => (viewer.isStaff ? viewer.schoolId : null)

// People ---------------------------------------------------------------------------------------------------------

const PERSON = 'display_name, grade, profile_private!profile_private_user_id_fkey(full_name)' as const
type Person = { display_name: string; grade: number | null; profile_private: { full_name: string | null } | null }

/** Names, grades and waiting times of one answer */
async function wordsFor(locale: Locale, now: Date) {
  const [t, tCommon] = await Promise.all([
    getTranslations({ locale, namespace: 'teacher' }),
    getTranslations({ locale, namespace: 'common' }),
  ])
  const gradeOf = (grade: number | null | undefined) => (grade ? formatGrade(grade, locale) : null)
  return {
    t,
    gradeOf,
    /** The legal name, else the one that everybody reads. Nobody may read an account that has left the school. */
    nameOf: (person: Person | null) =>
      person?.profile_private?.full_name || person?.display_name || tCommon('role.student'),
    /** The same for a name that is not the legal one */
    calledBy: (person: { display_name: string } | null) => person?.display_name || tCommon('role.student'),
    waiting: (since: string) => t('inbox.waiting', { days: waitingDays(since, now) }),
    /** Not said of what has come today */
    longest: (since: string | undefined) => {
      const days = since ? waitingDays(since, now) : 0
      return days > 0 ? t('inbox.oldest', { age: t('inbox.age', { days }) }) : null
    },
  }
}
type Words = Awaited<ReturnType<typeof wordsFor>>

// Works in a list ------------------------------------------------------------------------------------------------

const LISTED = `id, title, type, subject, status, submitted_at, reviewed_at, revision_count,
  author:profiles!works_author_id_fkey(${PERSON}),
  teams!works_team_id_fkey(name, team_members(user_id))` as const
type Listed = {
  author: Person | null
  teams: { name: string; team_members: unknown[] } | null
}

/** «Жанов Ербол · 10 класс». The title of a team's work may be only that of its hackathon, so the team is named (G4). */
const whoOf = ({ author, teams: team }: Listed, words: Words) =>
  team
    ? words.t('inbox.teamNamed', { name: team.name, n: team.team_members.length })
    : join(words.nameOf(author), words.gradeOf(author?.grade))

const isWaiting = (work: { status: string }) => work.status === 'submitted'

/** The oldest other work that waits: «Следующая работа». Without an answer there is no link, which is no reason to fail. */
export async function nextWaitingWork(supabase: Client, schoolId: string, workId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('works')
    .select('id')
    .eq('school_id', schoolId)
    .eq('status', 'submitted')
    .neq('id', workId)
    .order('submitted_at')
    .order('id')
    .limit(1)
    .maybeSingle()
  if (error) console.error({ scope: 'reviews.next', code: error.code }) // only the link «Следующая работа →» is missing
  return data?.id ?? null
}

// The inbox ------------------------------------------------------------------------------------------------------

/** Rows of a section */
const SHOWN = 3
/** Waiting students in the sheet of a teacher */
const STUDENTS = 50

/** The same people as «Ждут подтверждения» in the school hub: `waitingStudents` in src/features/admin/queries.ts */
const waitingStudents = (supabase: Client, school: string, options: Counted = LISTED_TOO) =>
  supabase
    .from('profile_private')
    .select('user_id, full_name, profiles!profile_private_user_id_fkey!inner(display_name, grade, created_at)', options)
    .eq('profiles.school_id', school)
    .eq('profiles.role', 'student')
    .not('profiles.onboarded_at', 'is', null)
    .is('profiles.school_verified_at', null)
    .is('membership_declined_at', null)

const waitingTeachers = (supabase: Client, school: string, options: Counted = LISTED_TOO) =>
  supabase
    .from('profile_private')
    .select(
      `user_id, full_name, school_admin_requested_at,
       profiles!profile_private_user_id_fkey!inner(display_name, staff_title, teacher_status_changed_at, created_at)`,
      options,
    )
    .eq('profiles.school_id', school)
    .eq('profiles.role', 'teacher')
    .eq('profiles.teacher_status', 'pending')

/**
 * How many participants wait for «Подтвердить список», by action. RLS shows a teacher the lists they curate. Of a sign-up
 * only the id of its action is asked for: hours and disputes are closed columns.
 */
async function toConfirm(supabase: Client, school: string, now: Date): Promise<Map<string, number>> {
  const rows = await everyRow('inbox.marked', (from, to) =>
    supabase
      .from('initiative_signups')
      .select('initiative_id, initiatives!inner(id)')
      .eq('status', 'attended')
      .is('confirmed_at', null)
      .eq('initiatives.school_id', school)
      .eq('initiatives.status', 'published')
      .lte('initiatives.ends_at', now.toISOString())
      .order('id')
      .range(from, to),
  )
  const counts = new Map<string, number>()
  for (const { initiative_id: id } of rows) counts.set(id, (counts.get(id) ?? 0) + 1)
  return counts
}

const NOTHING: TeacherInbox = {
  sections: [],
  primary: { kind: 'create', href: '/teacher/initiatives/new' },
  students: [],
  stats: null,
  firstRun: false,
}

/** Everything that waits for this teacher. Nothing here depends on another answer, so all of it is asked at once. */
export async function getTeacherInbox(viewer: Viewer, locale: Locale, now = new Date()): Promise<TeacherInbox> {
  const school = schoolOf(viewer)
  if (!school) return NOTHING
  const supabase = await createClient()
  const day = almatyDayRange(almatyToday(now))
  const [words, works, ended, marked, proposals, starting, students, teachers, reports, stats, own] = await Promise.all(
    [
      wordsFor(locale, now),
      supabase
        .from('works')
        .select(LISTED, { count: 'exact' })
        .eq('school_id', school)
        .eq('status', 'submitted')
        .order('submitted_at')
        .order('id')
        .limit(SHOWN),
      everyRow('inbox.ended', (from, to) =>
        supabase
          .from('initiatives')
          .select('id, title, starts_at, ends_at, created_by, approved_by')
          .eq('school_id', school)
          .eq('status', 'published')
          .lte('ends_at', now.toISOString())
          .order('ends_at')
          .order('id')
          .range(from, to),
      ),
      toConfirm(supabase, school, now),
      supabase
        .from('initiatives')
        .select(
          `id, title, preferred_curator_id, updated_at,
         proposer:profiles!initiatives_created_by_fkey(display_name, grade),
         curator:profiles!initiatives_preferred_curator_id_fkey(display_name)`,
          { count: 'exact' },
        )
        .eq('school_id', school)
        .eq('status', 'pending_approval')
        .order('updated_at') // nothing says when it was sent, only when the student has last saved it
        .order('id')
        .limit(SHOWN),
      everyRow('inbox.today', (from, to) =>
        supabase
          .from('initiatives')
          .select('id, title, starts_at, ends_at, location, capacity, registered_count, created_by, approved_by')
          .eq('school_id', school)
          .eq('status', 'published')
          .gte('starts_at', day.from)
          .lt('starts_at', day.to)
          .order('starts_at')
          .order('id')
          .range(from, to),
      ),
      waitingStudents(supabase, school).order('profiles(created_at)').order('user_id').limit(STUDENTS),
      viewer.isSchoolAdmin ? waitingTeachers(supabase, school) : null,
      getReportQueue(viewer, locale),
      getSchoolStats(school).catch((error: Error) => {
        console.error({ scope: 'inbox', error: error.message }) // «stats: <code>»
        return null // only a card at the end of the page
      }),
      supabase.from('initiatives').select('id', HEAD).eq('created_by', viewer.id),
    ],
  )
  check('inbox.works', works.error)
  check('inbox.proposals', proposals.error)
  check('inbox.students', students.error)
  check('inbox.teachers', teachers?.error ?? null)
  check('inbox.own', own.error)
  const { t, calledBy, gradeOf, waiting, longest } = words

  const lists = ended.filter((one) => isCurator(one, viewer) && marked.has(one.id))
  const today = starting.filter((one) => isCurator(one, viewer))
  const newcomers = (teachers?.data ?? [])
    .map((one) => ({ ...one, since: one.profiles.teacher_status_changed_at ?? one.profiles.created_at }))
    .toSorted((a, b) => Date.parse(a.since) - Date.parse(b.since))
  const studentRows = students.data!.map(({ user_id, full_name, profiles }): InboxRow => ({
    id: user_id,
    title: full_name || profiles.display_name,
    meta: join(gradeOf(profiles.grade), waiting(profiles.created_at)),
    href: null,
    round: null,
  }))
  const curatorOf = ({
    preferred_curator_id: id,
    curator,
  }: {
    preferred_curator_id: string | null
    curator: { display_name: string } | null
  }) => {
    if (id === viewer.id) return t('inbox.askedYou')
    return curator ? t('inbox.askedOther', { name: curator.display_name }) : t('inbox.needsCurator')
  }

  const hub = (view: string) => `/teacher/school?view=${view}`
  const sections: InboxSection[] = [
    {
      key: 'reviews',
      count: works.count ?? 0,
      longest: longest(works.data![0]?.submitted_at ?? undefined),
      rows: works.data!.map((work) => {
        const round = roundOf(work.revision_count)
        return {
          id: work.id,
          title: work.title,
          meta: join(whoOf(work, words), work.submitted_at && waiting(work.submitted_at)),
          href: `/teacher/reviews/${work.id}`,
          round: round > 1 ? round : null,
        }
      }),
      allHref: '/teacher/reviews',
    },
    {
      key: 'confirm',
      count: lists.length,
      longest: longest(lists[0]?.ends_at),
      rows: lists.map((one) => ({
        id: one.id,
        title: one.title,
        // The day tells two actions with one title apart
        meta: join(formatShortDate(one.starts_at, locale), t('inbox.confirmRow', { n: marked.get(one.id)! })),
        href: `/teacher/initiatives/${one.id}`,
        round: null,
      })),
      allHref: '/teacher/initiatives',
    },
    {
      key: 'proposals',
      count: proposals.count ?? 0,
      longest: longest(proposals.data![0]?.updated_at),
      rows: proposals.data!.map((one) => ({
        id: one.id,
        title: one.title,
        meta: join(calledBy(one.proposer), gradeOf(one.proposer?.grade), curatorOf(one)),
        href: '/teacher/initiatives?seg=pending',
        round: null,
      })),
      allHref: '/teacher/initiatives?seg=pending',
    },
    {
      key: 'today',
      count: today.length,
      longest: null,
      rows: today.map((one) => ({
        id: one.id,
        title: one.title,
        meta: join(`${formatTime(one.starts_at, locale)}–${formatTime(one.ends_at, locale)}`, one.location),
        href: `/teacher/initiatives/${one.id}`,
        round: null,
        ...(one.capacity && { places: { taken: one.registered_count, capacity: one.capacity } }),
      })),
      allHref: today.length > SHOWN ? '/teacher/initiatives' : null,
    },
    {
      key: 'students',
      count: students.count ?? 0,
      longest: longest(students.data![0]?.profiles.created_at),
      rows: studentRows,
      allHref: viewer.isSchoolAdmin ? hub('students') : null,
    },
    {
      key: 'teachers',
      count: teachers?.count ?? 0,
      longest: longest(newcomers[0]?.since),
      rows: newcomers.map(({ user_id, full_name, school_admin_requested_at, profiles, since }) => ({
        id: user_id,
        title: full_name || profiles.display_name,
        meta: join(profiles.staff_title, school_admin_requested_at && t('school.deputyRequested'), waiting(since)),
        href: hub('teachers'),
        round: null,
      })),
      allHref: hub('teachers'),
    },
    {
      key: 'reports',
      count: reports.length,
      longest: longest(reports[0]?.since),
      rows: reports.map(({ target, title, reasons }) => ({
        id: target.id,
        title: title ?? t('school.itemGone'),
        meta: join(
          t(`school.target.${target.type}`),
          t('school.reportCount', { n: reasons.reduce((sum, { count }) => sum + count, 0) }),
        ),
        href: hub('reports'),
        round: null,
      })),
      allHref: hub('reports'),
    },
  ]
  const waitingSections = sections
    .filter(({ count }) => count > 0)
    .map((section) => ({ ...section, rows: section.rows.slice(0, SHOWN) }))
  return {
    sections: waitingSections,
    primary: pickPrimary({ sections: waitingSections }),
    students: studentRows,
    stats: stats && {
      participants: stats.totals.participants,
      works: stats.totals.projects + stats.totals.research,
      hours: stats.totals.volunteer_hours,
    },
    firstRun: own.count === 0,
  }
}

/** Every screen of the cabinet waits for the dot, so the dot does not wait long for its numbers. */
const DOT_WITHIN_MS = 1500

/**
 * The dot on «Входящие»: does any section of the inbox have something in it? It is asked on every screen of the cabinet, so
 * this only counts, and a number that does not come takes nothing away but the dot.
 */
export async function getInboxDot(viewer: Viewer, now = new Date()): Promise<boolean> {
  const school = schoolOf(viewer)
  if (!school) return false
  const supabase = await createClient()
  const day = almatyDayRange(almatyToday(now))
  const count = (table: 'works' | 'initiatives') => supabase.from(table).select('id', HEAD).eq('school_id', school)
  const starting = count('initiatives').eq('status', 'published').gte('starts_at', day.from).lt('starts_at', day.to)
  const queries = [
    count('works').eq('status', 'submitted'),
    count('initiatives').eq('status', 'pending_approval'),
    supabase
      .from('initiatives')
      .select('id, initiative_signups!inner(id)', HEAD)
      .eq('school_id', school)
      .eq('status', 'published')
      .lte('ends_at', now.toISOString())
      .eq('initiative_signups.status', 'attended')
      .is('initiative_signups.confirmed_at', null),
    viewer.isSchoolAdmin ? starting : starting.or(`created_by.eq.${viewer.id},approved_by.eq.${viewer.id}`),
    waitingStudents(supabase, school, HEAD),
    ...(viewer.isSchoolAdmin
      ? [
          waitingTeachers(supabase, school, HEAD),
          supabase.from('reports').select('id', HEAD).eq('school_id', school).eq('status', 'open'),
        ]
      : []),
  ]
  const soon = AbortSignal.timeout(DOT_WITHIN_MS)
  const counts = await Promise.all(queries.map((query) => query.abortSignal(soon)))
  // An answer without a body says no more than its status; 0 is no answer at all
  for (const { error, status } of counts) if (error) console.error({ scope: 'inbox.dot', status })
  return counts.some(({ count }) => count)
}

// The queue ------------------------------------------------------------------------------------------------------

async function subjectLabels(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'common.subjects' })
  return (subject: string | null) => {
    const key = workSubject(subject)
    return key ? t(key) : capitalizeFirst(subject?.trim() ?? '') || null
  }
}

type QueueWork = Listed & {
  id: string
  title: string
  type: ReviewRow['type']
  subject: string | null
  status: ReviewRow['status']
  submitted_at: string | null
  reviewed_at: string | null
  revision_count: number
}
const at = (iso: string | null) => (iso ? Date.parse(iso) : 0)

/** «Ждут» and «Мои» */
async function readQueue(
  supabase: Client,
  school: string,
  viewer: Viewer,
  seg: 'waiting' | 'mine',
): Promise<QueueWork[]> {
  const page = (from: number, to: number) => {
    const works = supabase.from('works').select(LISTED).eq('school_id', school)
    return seg === 'waiting'
      ? works.eq('status', 'submitted').order('submitted_at').order('id').range(from, to)
      : works.eq('reviewer_id', viewer.id).neq('status', 'draft').order('id').range(from, to)
  }
  const works = await everyRow(`queue.${seg}`, page)
  if (seg === 'waiting') return works
  // What still waits, the oldest first, then what has been decided, the newest first
  return works.sort(
    (a, b) =>
      Number(isWaiting(b)) - Number(isWaiting(a)) ||
      (isWaiting(a) ? at(a.submitted_at) - at(b.submitted_at) : at(b.reviewed_at) - at(a.reviewed_at)),
  )
}

/** «Готово»: every decision of this teacher, also two on one work */
const readDecisions = (supabase: Client, school: string, viewer: Viewer) =>
  everyRow('queue.done', (from, to) =>
    supabase
      .from('work_reviews')
      .select(
        `id, decision, created_at,
         works!work_reviews_work_id_fkey!inner(${LISTED}, work_reviews!work_reviews_work_id_fkey(decision, created_at))`,
      )
      .eq('reviewer_id', viewer.id)
      .eq('works.school_id', school)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  )

const distinct = <T>(values: (T | null)[]) => [...new Set(values)].filter((value): value is T => value !== null)

/** The works of one segment, narrowed by the filters. The numbers of the segments and the values to filter by ignore them. */
export async function getReviewQueue(
  viewer: Viewer,
  state: ReviewQueueState,
  locale: Locale,
  now = new Date(),
): Promise<ReviewQueue> {
  const school = schoolOf(viewer)
  if (!school) return { rows: [], counts: { waiting: 0, mine: 0, done: 0 }, subjects: [], grades: [] }
  const supabase = await createClient()
  const count = () => supabase.from('works').select('id', HEAD).eq('school_id', school)
  const { seg } = state
  const [words, subjectOf, works, decisions, waiting, mine, done] = await Promise.all([
    wordsFor(locale, now),
    subjectLabels(locale),
    seg === 'done' ? [] : readQueue(supabase, school, viewer, seg),
    seg === 'done' ? readDecisions(supabase, school, viewer) : [],
    count().eq('status', 'submitted'),
    count().eq('reviewer_id', viewer.id).neq('status', 'draft'),
    supabase
      .from('work_reviews')
      .select('id, works!work_reviews_work_id_fkey!inner(id)', HEAD)
      .eq('reviewer_id', viewer.id)
      .eq('works.school_id', school),
  ])
  check('queue.counts', waiting.error ?? mine.error ?? done.error)

  const toRow = (work: QueueWork, rest: Pick<ReviewRow, 'key' | 'round' | 'decision' | 'when'>): ReviewRow => ({
    id: work.id,
    title: work.title,
    type: work.type,
    subject: work.subject?.trim() || null,
    subjectLabel: subjectOf(work.subject),
    who: whoOf(work, words),
    authorGrade: work.author?.grade ?? null,
    status: work.status,
    ...rest,
  })
  const rows = [
    ...works.map((work) =>
      toRow(work, {
        key: work.id,
        round: roundOf(work.revision_count),
        decision: null,
        when: isWaiting(work)
          ? words.waiting(work.submitted_at!)
          : work.reviewed_at
            ? formatShortDate(work.reviewed_at, locale)
            : '',
      }),
    ),
    ...decisions.map(({ id, decision, created_at, works: { work_reviews: all, ...work } }) =>
      toRow(work, {
        key: id,
        // A new round starts when a work comes back after «На доработку»
        round: roundOf(
          all.filter((one) => one.decision === 'needs_revision' && at(one.created_at) < at(created_at)).length,
        ),
        decision: decision as ReviewDecision,
        when: formatShortDate(created_at, locale),
      }),
    ),
  ]
  return {
    rows: filterReviews(rows, state),
    counts: { waiting: waiting.count ?? 0, mine: mine.count ?? 0, done: done.count ?? 0 },
    subjects: distinct(rows.map(({ subject }) => subject))
      .map((value) => ({ value, label: subjectOf(value) ?? value }))
      .sort((a, b) => a.label.localeCompare(b.label, locale)),
    grades: distinct(rows.map(({ authorGrade }) => authorGrade)).sort((a, b) => a - b),
  }
}

// One work -------------------------------------------------------------------------------------------------------

const REVIEWED =
  `status, reviewer_id, created_at, submitted_at, revision_count, last_grade, defended_at, is_hidden, hidden_reason,
  author:profiles!works_author_id_fkey(${PERSON}),
  asked:profiles!works_reviewer_id_fkey(display_name),
  teams!works_team_id_fkey(name, team_members(profiles!team_members_user_id_fkey(${PERSON})))` as const

/** What `get_work` answers to the staff of the school */
type MaskedWork = StoredWork & {
  reviews: {
    decision: ReviewDecision
    grade: number | null
    comment: string | null
    defended_at: string | null
    created_at: string
    reviewer: string | null
  }[]
}

/** null when this viewer may not read the work: it is of another school, taken back, or it does not exist. */
export async function getReviewWork(viewer: Viewer, id: string, locale: Locale): Promise<ReviewWork | null> {
  const school = schoolOf(viewer)
  if (!school || !z.uuid().safeParse(id).success) return null
  const supabase = await createClient()
  // One after the other: the text on the screen must not be older than the `version` that the decision is about (G3).
  const { data: row, error } = await supabase
    .from('works')
    .select(REVIEWED)
    .eq('id', id)
    .eq('school_id', school)
    .neq('status', 'draft')
    .maybeSingle()
  check('review.work', error)
  if (!row) return null
  const [read, { nameOf, gradeOf }, nextId] = await Promise.all([
    supabase.rpc('get_work', { p_work_id: id }),
    wordsFor(locale, new Date()),
    nextWaitingWork(supabase, school, id),
  ])
  check('review.content', read.error)
  const work = read.data as MaskedWork | null
  if (!work) return null
  const content = await readContent(supabase, work, locale)

  const person = (one: Person | null) => ({ name: nameOf(one), grade: gradeOf(one?.grade) })
  const { reviews } = work
  return {
    id,
    type: content.type,
    title: content.title,
    description: content.description,
    subject: content.subject,
    tags: content.tags,
    links: content.links,
    files: content.files,
    status: row.status,
    round: roundOf(row.revision_count),
    author: person(row.author),
    team: row.teams && {
      name: row.teams.name,
      members: row.teams.team_members
        .map(({ profiles }) => person(profiles))
        .sort((a, b) => a.name.localeCompare(b.name, locale)),
    },
    submittedOn: row.submitted_at && formatShortDate(row.submitted_at, locale),
    version: row.submitted_at,
    // «Решить можете и вы» is said of a work that waits
    askedReviewer: (isWaiting(row) && row.reviewer_id !== viewer.id && row.asked?.display_name) || null,
    history: reviews
      // A defence recorded later repeats the decision before it. It is no round: its date stands on the work.
      .filter(({ decision }, i) => decision !== 'reviewed' || reviews[i + 1]?.decision !== 'reviewed')
      .map(({ decision, grade, comment, reviewer, created_at }) => ({
        decision,
        mark: grade,
        comment,
        reviewer,
        date: formatShortDate(created_at, locale),
      })),
    timeline: timelineFromWork({
      createdAt: row.created_at,
      submittedAt: row.submitted_at,
      status: row.status,
      reviews,
    }).map(({ kind, at }) => ({ kind, date: formatShortDate(at, locale) })),
    lastMark: row.last_grade,
    defendedOn: row.defended_at && formatShortDateWithYear(row.defended_at, locale),
    hidden: row.is_hidden ? (row.hidden_reason === 'reports' ? 'reports' : 'moderation') : null,
    nextId,
  }
}
