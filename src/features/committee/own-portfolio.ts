// My own portfolio: what a committee would see of me (P5-S19) and the file I take along (P5-S17). Everything is read with my
// own session. `committee_student_detail` is never asked here: every call of it stands in «Кто смотрел мой профиль».
import 'server-only'
import { summarizeHours } from '@/features/profile/hours'
import { check, readContent, type StoredWork } from '@/features/works/queries'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import { fromCommitteeDetail, type Materials } from './portfolio'
import { portfolioFormat } from './queries'
import type { Portfolio, PortfolioWork } from './types'

/** What PostgREST returns at most in one answer (`max_rows`) */
const LIST = 1000

const WORK = `id, type, title, summary, subject, tags, visibility, reviewed_at, defended_at, author_id, team_id,
  teams!works_team_id_fkey(team_members(user_id)),
  work_reviews(decision, created_at, profiles!work_reviews_reviewer_id_fkey(display_name))` as const

async function readRows(viewer: Viewer) {
  const supabase = await createClient()
  const [person, ledger, confirmed, works, certificates] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        `id, display_name, grade, avatar_preset, bio, skills, interests, schools(ru:name_ru, kk:name_kk, en:name_en),
         profile_private!profile_private_user_id_fkey(full_name)`,
      )
      .eq('id', viewer.id)
      .single(),
    supabase
      .from('hours_ledger')
      .select('hours, created_at, initiative_id, initiatives(title, starts_at, ends_at)')
      .eq('user_id', viewer.id)
      .limit(LIST),
    supabase
      .from('initiative_signups')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', viewer.id)
      .not('confirmed_at', 'is', null),
    supabase
      .from('works')
      .select(WORK)
      .eq('status', 'reviewed')
      .eq('is_hidden', false)
      .order('reviewed_at', { ascending: false })
      .limit(LIST),
    supabase
      .from('certificates')
      .select('code, kind, title, issued_at, hours')
      .eq('recipient_id', viewer.id)
      .eq('status', 'issued')
      .order('issued_at', { ascending: false })
      .limit(LIST),
  ])
  check('portfolio.own', person.error ?? ledger.error ?? confirmed.error ?? works.error ?? certificates.error)
  return {
    person: person.data!,
    ledger: ledger.data!,
    confirmed: confirmed.count ?? 0,
    // Asked again: RLS gives the staff every work of the school.
    works: works.data!.filter(
      (work) => work.author_id === viewer.id || work.teams?.team_members.some(({ user_id }) => user_id === viewer.id),
    ),
    certificates: certificates.data!,
  }
}
type Rows = Awaited<ReturnType<typeof readRows>>

/** The booking of an action and its corrections in one line, the latest action first. What adds up to nothing is left out. */
function hoursByAction(ledger: Rows['ledger']) {
  const actions = new Map<string | null, { title: string | null; ends_at: string | null; hours: number }>()
  for (const { initiative_id: id, hours, initiatives: action } of ledger) {
    const sum = actions.get(id)?.hours ?? 0
    // The title of an action that I can no longer read stays empty (docs/01 §7.8).
    actions.set(id, { title: action?.title ?? null, ends_at: action?.ends_at ?? null, hours: sum + hours })
  }
  return [...actions.values()]
    .map((row) => ({ ...row, hours: Math.round(row.hours * 10) / 10 }))
    .filter(({ hours }) => hours > 0)
    .toSorted((a, b) => (b.ends_at ? Date.parse(b.ends_at) : 0) - (a.ends_at ? Date.parse(a.ends_at) : 0))
}

/** Under the names of `committee_student_detail`: the same functions make a page or a file out of either. */
function toDetail({ person, ledger, confirmed, works, certificates }: Rows, now: Date) {
  const { schoolYear, lifetime } = summarizeHours({
    ledger: ledger.map((row) => ({
      hours: row.hours,
      createdAt: row.created_at,
      startsAt: row.initiatives?.starts_at ?? null,
    })),
    signups: [],
    now,
  })
  const { schools: school, profile_private: own, ...profile } = person
  return {
    schoolYear,
    detail: {
      ...profile,
      full_name: own?.full_name || person.display_name,
      school,
      hours_total: lifetime,
      events_confirmed: confirmed,
      hours_by_initiative: hoursByAction(ledger),
      works: works.map((work) => ({
        id: work.id,
        type: work.type,
        title: work.title,
        summary: work.summary,
        subject: work.subject,
        tags: work.tags,
        reviewed_at: work.reviewed_at,
        defended_at: work.defended_at,
        team_work: work.team_id !== null,
        reviewer:
          work.work_reviews
            .filter(({ decision }) => decision === 'reviewed')
            .toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]?.profiles?.display_name ?? null,
      })),
      certificates,
    },
  }
}

/** For my own file: every reviewed work of mine and of my teams, whoever may see it. `schoolYear` as on /me. */
export const getOwnDetail = async (viewer: Viewer, now = new Date()) => toDetail(await readRows(viewer), now)

/**
 * What a committee would open, read the same way. A work that I have written: everything, under its original name. A work of
 * my team by somebody else: what everybody may read. null: only the card of the work. A committee opens more of it when that
 * teammate is open to committees, but whether they are is not for me to know.
 */
async function readMaterials(
  { id, author_id, visibility }: Rows['works'][number],
  viewer: Viewer,
  locale: Locale,
): Promise<Materials | null> {
  const mine = author_id === viewer.id
  if (!mine && visibility !== 'public') return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc(mine ? 'get_work' : 'showcase_work', { p_work_id: id })
  check('portfolio.work', error)
  const work = data as unknown as StoredWork | null
  if (!work) return null
  const { files, links } = await readContent(supabase, work, locale)
  // Everybody reads the links of a public work in the showcase. Of any other one `get_work` tells a committee only that it has some
  return { files, links: visibility === 'public' || links.length === 0 ? links : 'school' }
}

/** «Как меня видит комиссия»: the page of a committee, made from my own rows. Works that only the school's staff see are not in it. */
export async function getOwnPortfolio(viewer: Viewer, locale: Locale): Promise<Portfolio> {
  const rows = await readRows(viewer)
  const works = rows.works.filter(({ visibility }) => visibility !== 'private')
  const [format, materials] = await Promise.all([
    portfolioFormat(locale),
    Promise.all(works.map(async (work) => [work.id, await readMaterials(work, viewer, locale)] as const)),
  ])
  const portfolio = fromCommitteeDetail(toDetail({ ...rows, works }, new Date()).detail, format)
  const of = new Map(materials)
  const withFiles = (list: PortfolioWork[]) => list.map((work) => ({ ...work, ...of.get(work.id) }))
  return { ...portfolio, research: withFiles(portfolio.research), projects: withFiles(portfolio.projects) }
}
