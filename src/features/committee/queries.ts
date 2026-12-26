// What an admissions committee reads (P5 §5.4, §6.2.6 to §6.2.8) and what its students see of that (§6.2.11): only students who
// agreed, only what their school has confirmed. The legal name comes from the audited page alone. No mark, comment or contact
// is asked for here, so none can leave the server (R6, N6, N9).
import 'server-only'
import { getTranslations } from 'next-intl/server'
import { cache } from 'react'
import { z } from 'zod'
import { isArtName } from '@/config/art'
import { brand } from '@/config/brand'
import { categoryKeys, isCategory } from '@/config/categories'
import { WORK_SUBJECTS } from '@/config/subjects'
import { unhyphened } from '@/features/search/state'
import {
  check,
  readContent,
  schoolName,
  type Client,
  type PublicSchool,
  type StoredWork,
} from '@/features/works/queries'
import type { WorkFileItem } from '@/features/works/types'
import { locales, type Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear, formatShortDate } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'
import { COMMITTEE_PAGE, toRpcArgs } from './filters'
import { fromCommitteeDetail, type PortfolioFormat } from './portfolio'
import type { CommitteeQuery, Portfolio, PortfolioWork, ProfileView, StudentCardItem } from './types'

/** What `committee_search` returns at most in one call */
const SEARCH_MAX = 50

const artOf = (preset: string | null) => (preset && isArtName(preset) ? preset : null)

// Words ------------------------------------------------------------------------------------------------------

const named = <Key extends string>(keys: readonly Key[], inEach: ((key: Key) => string)[]) =>
  Object.fromEntries(keys.map((key) => [key, inEach.map((t) => t(key))])) as Record<Key, string[]>
/** Directions and subjects in the three languages: whichever of the words somebody has typed as a tag, it is found. */
async function allNames() {
  const [directions, subjects] = await Promise.all([
    Promise.all(locales.map((locale) => getTranslations({ locale, namespace: 'categories' }))),
    Promise.all(locales.map((locale) => getTranslations({ locale, namespace: 'common.subjects' }))),
  ])
  return [named(categoryKeys, directions), named(WORK_SUBJECTS, subjects)] as const
}

/** Skills, then interests by their names. Somebody who has typed «экология» as a skill reads the word once. */
async function tagsIn(locale: Locale) {
  const t = await getTranslations({ locale, namespace: 'categories' })
  return (skills: string[], interests: string[]): string[] => {
    const tags = new Map<string, string>()
    for (const tag of [...skills, ...interests.map((one) => (isCategory(one) ? t(one) : one))]) {
      const word = unhyphened(tag).toLowerCase()
      if (!tags.has(word)) tags.set(word, tag)
    }
    return [...tags.values()]
  }
}

/** «9 класс · Школа BINOM» */
const lineOf = (grade: number | null, school: string | null, locale: Locale) =>
  [grade !== null && formatGrade(grade, locale), school].filter(Boolean).join(' · ')

// The search -------------------------------------------------------------------------------------------------

/** The function answers only a live seat and the admin, and only with students who are open to committees right now. */
async function search(supabase: Client, query: CommitteeQuery, p_limit: number, p_offset = 0) {
  const { data, error } = await supabase.rpc('committee_search', {
    ...toRpcArgs(query, ...(await allNames())),
    p_limit,
    p_offset,
  })
  check('committee.search', error)
  return data!
}

export type StudentsPage = {
  items: StudentCardItem[]
  /** Rows before these: the table reads «{offset + 1}–{offset + items.length}» */
  offset: number
  /** Where «Показать ещё» goes on; null after the last student. How many match in all nobody knows: «20+ учеников». */
  next: number | null
}

/** One page of cards from `offset` on. The order is that of the database, there is no other one (docs/02 §7.21). */
export async function readStudents(query: CommitteeQuery, offset: number, locale: Locale): Promise<StudentsPage> {
  const supabase = await createClient()
  const [rows, tagsOf] = await Promise.all([search(supabase, query, COMMITTEE_PAGE + 1, offset), tagsIn(locale)])
  const shown = rows.slice(0, COMMITTEE_PAGE)
  const starred = await starredOf(
    supabase,
    shown.map((row) => row.student_id),
  )
  return {
    items: shown.map((row) => ({
      id: row.student_id,
      name: row.display_name,
      avatar: artOf(row.avatar_preset),
      line: lineOf(row.grade, schoolName(row.school as unknown as PublicSchool, locale), locale),
      tags: tagsOf(row.skills, row.interests),
      counts: {
        projects: row.project_count,
        research: row.research_count,
        hours: row.hours_total,
        certificates: row.certificates_count,
      },
      saved: starred.has(row.student_id),
      note: null,
    })),
    offset,
    next: rows.length > COMMITTEE_PAGE ? offset + COMMITTEE_PAGE : null,
  }
}

/** /committee as its address says: `query.page` counts from 1. */
export const searchStudents = (query: CommitteeQuery, locale: Locale): Promise<StudentsPage> =>
  readStudents(query, (query.page - 1) * COMMITTEE_PAGE, locale)

/** «Показать {n}» in the sheet: at most 50 are counted, `more` means «50+». */
export async function countStudents(query: CommitteeQuery): Promise<{ n: number; more: boolean }> {
  const n = (await search(await createClient(), query, SEARCH_MAX)).length
  return { n, more: n === SEARCH_MAX }
}

/** Which of these students are on my list. RLS shows nobody else's. */
async function starredOf(supabase: Client, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  const { data, error } = await supabase.from('shortlists').select('student_id').in('student_id', ids)
  check('committee.starred', error)
  return new Set(data!.map((row) => row.student_id))
}

// The portfolio ----------------------------------------------------------------------------------------------

export type StudentPage =
  | { state: 'ok'; portfolio: Portfolio; /** On my shortlist */ saved: boolean }
  /** `hidden`: there is no such student, or not for committees. `limited`: more than 300 portfolios in this hour. */
  | { state: 'hidden' | 'limited' }

/** The words and the dates of a portfolio, for the student's own preview as well */
export async function portfolioFormat(locale: Locale): Promise<PortfolioFormat> {
  const [category, subject] = await Promise.all([
    getTranslations({ locale, namespace: 'categories' }),
    getTranslations({ locale, namespace: 'common.subjects' }),
  ])
  return {
    locale,
    date: (iso) => formatDateWithYear(iso, locale),
    gradeLabel: (classYear) => formatGrade(classYear, locale),
    subject: (key) => subject(key),
    category: (key) => category(key),
  }
}

/** What `get_work` gives this viewer; null for a team's work whose author is not open to committees. */
async function filesOf(supabase: Client, id: string, locale: Locale): Promise<WorkFileItem[] | null> {
  const { data, error } = await supabase.rpc('get_work', { p_work_id: id })
  check('committee.work', error)
  const work = data as unknown as StoredWork | null
  return work && (await readContent(supabase, work, locale)).files
}

/**
 * Every call is a view that the student reads in «Кто смотрел мой профиль», and 300 an hour are allowed. So it runs once per
 * request, whoever asks and in whichever language.
 */
const openStudent = cache(
  async (id: string) => await (await createClient()).rpc('committee_student_detail', { p_student_id: id }),
)

/**
 * The page of one student and nothing else: never for a list, a preview or a title. Links to the page carry
 * `prefetch={false}`, and nothing on it calls `refresh()`.
 */
export async function getStudentPortfolio(id: string, locale: Locale): Promise<StudentPage> {
  if (!z.uuid().safeParse(id).success) return { state: 'hidden' }
  const { data, error } = await openStudent(id)
  if (error?.message === 'student_not_found') return { state: 'hidden' }
  if (error?.code === 'PT429') return { state: 'limited' }
  check('committee.student', error)
  const [supabase, format] = await Promise.all([createClient(), portfolioFormat(locale)])
  const portfolio = fromCommitteeDetail(data, format)
  const withFiles = (works: PortfolioWork[]) =>
    Promise.all(works.map(async (work) => ({ ...work, files: await filesOf(supabase, work.id, locale) })))
  const [research, projects, starred] = await Promise.all([
    withFiles(portfolio.research),
    withFiles(portfolio.projects),
    starredOf(supabase, [id]),
  ])
  return { state: 'ok', portfolio: { ...portfolio, research, projects }, saved: starred.has(id) }
}

// The shortlist ----------------------------------------------------------------------------------------------

/**
 * My list, the latest star first. It never asks `committee_student_detail`: that would tell every student on it about a view
 * at each visit, so a card knows the hours and no other count (ruling 7). Whoever is not open to committees any more has no
 * readable profile and is not on the list.
 */
export async function getShortlist(viewer: Viewer, locale: Locale): Promise<StudentCardItem[]> {
  const supabase = await createClient()
  const [{ data, error }, tagsOf] = await Promise.all([
    supabase
      .from('shortlists')
      .select(
        `student_id, note, profiles!shortlists_student_id_fkey!inner(
          display_name, grade, avatar_preset, skills, interests,
          schools(ru:name_ru, kk:name_kk, en:name_en), hours_ledger!hours_ledger_user_id_fkey(hours))`,
      )
      .eq('owner_id', viewer.id)
      .order('created_at', { ascending: false })
      .order('id')
      .limit(1000),
    tagsIn(locale),
  ])
  check('committee.shortlist', error)
  return data!.map(({ student_id, note, profiles: person }) => ({
    id: student_id,
    name: person.display_name,
    avatar: artOf(person.avatar_preset),
    line: lineOf(person.grade, person.schools && schoolName(person.schools, locale), locale),
    tags: tagsOf(person.skills, person.interests),
    counts: { hours: sumOf(person.hours_ledger) },
    saved: true,
    note,
  }))
}

/** Tenths of an hour, added without the dust of binary fractions */
const sumOf = (rows: { hours: number }[]) => Math.round(rows.reduce((sum, { hours }) => sum + hours, 0) * 10) / 10

// Who has looked ---------------------------------------------------------------------------------------------

/** «Demo University · 12 дек.», one row for every time my portfolio was opened or exported, the latest first */
export async function getProfileViews(locale: Locale): Promise<ProfileView[]> {
  const supabase = await createClient()
  const [t, { data, error }] = await Promise.all([
    getTranslations({ locale, namespace: 'privacy' }),
    supabase.rpc('my_profile_views', { p_limit: 50 }),
  ])
  check('committee.views', error)
  return data!.map(({ viewed_at, institution }, i) => ({
    id: String(i),
    who: institution === 'admin' ? t('viewerAdmin', { brand: brand.name }) : institution,
    date: formatShortDate(viewed_at, locale),
  }))
}
