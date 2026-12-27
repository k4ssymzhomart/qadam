// Numbers of one school, of all schools and of the whole platform (P5 §6.2.5, §6.2.13, §6.2.14) [F5.3]. `stats()` counts in
// the database and decides who gets more than the totals. Nothing here is about one person.
import 'server-only'
import { check, schoolName, type Client } from '@/features/works/queries'
import type { Locale } from '@/i18n/locales'
import { createClient } from '@/lib/supabase/server'
import { shouldShowCounters } from './counters'
import type { AdminSchoolStats, PortalCounters, SchoolStats, UsersByRole } from './types'

/** The totals are for everybody; the rest only for the staff of that school and the admin. */
type Counted = SchoolStats['totals'] &
  Partial<
    SchoolStats['active'] & {
      pending_reviews: number
      pending_teachers: number
      unverified_students: number
      pending_proposals: number
      open_reports: number
    }
  >

async function readSchool(supabase: Client, schoolId: string | null): Promise<SchoolStats> {
  const { data, error } = await supabase.rpc('stats', schoolId ? { p_school_id: schoolId } : {})
  check('stats', error)
  const n = data as Counted
  return {
    totals: {
      students: n.students,
      teachers: n.teachers,
      participants: n.participants,
      volunteer_hours: n.volunteer_hours,
      initiatives: n.initiatives,
      projects: n.projects,
      research: n.research,
      certificates: n.certificates,
      hackathons: n.hackathons,
    },
    active: { dau: n.dau ?? 0, wau: n.wau ?? 0, mau: n.mau ?? 0 },
    queues: {
      works: n.pending_reviews ?? 0,
      teachers: n.pending_teachers ?? 0,
      students: n.unverified_students ?? 0,
      proposals: n.pending_proposals ?? 0,
      reports: n.open_reports ?? 0,
    },
  }
}

/** For the staff of the school; null is the whole platform, for the admin. */
export const getSchoolStats = async (schoolId: string | null): Promise<SchoolStats> =>
  readSchool(await createClient(), schoolId)

/** /admin: every active school */
export async function getAdminStats(locale: Locale): Promise<AdminSchoolStats[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('schools')
    .select('id, name_ru, name_kk, name_en')
    .eq('is_active', true)
    .order('name_ru')
  check('stats.schools', error)
  return Promise.all(
    data!.map(async ({ id, name_ru: ru, name_kk: kk, name_en: en }) => ({
      id,
      name: schoolName({ ru, kk, en }, locale),
      stats: await readSchool(supabase, id),
    })),
  )
}

const ROLES = ['student', 'teacher', 'school_admin', 'committee', 'admin'] as const

/** Every account, also one that has not finished the first steps: such a person is still a student for the database. */
export async function getUsersByRole(): Promise<UsersByRole> {
  const supabase = await createClient()
  const counts = await Promise.all(
    ROLES.map((role) => supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', role)),
  )
  check('stats.roles', counts.find(({ error }) => error)?.error ?? null)
  return Object.fromEntries(ROLES.map((role, i) => [role, counts[i]!.count ?? 0])) as UsersByRole
}

/** The page is there to sign in: it does not wait long for a line of numbers, and it never fails because of it. */
const WITHIN_MS = 1500

/** The strip on `/` (P5-S18). null: a number is still too small to show, or the numbers did not come. */
export async function getPortalCounters(): Promise<PortalCounters | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('stats').abortSignal(AbortSignal.timeout(WITHIN_MS))
  if (error) {
    console.error({ scope: 'stats.portal', code: error.code })
    return null
  }
  const n = data as Counted
  const counters = { hours: n.volunteer_hours, works: n.projects + n.research, actions: n.initiatives }
  return shouldShowCounters(counters) ? counters : null
}
