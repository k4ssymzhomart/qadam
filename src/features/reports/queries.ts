// The school's queue of complaints (P5-S8) [N9]. RLS gives other people's reports to the school_admin alone. Who complained
// is not even asked for: nothing here selects `reporter_id`.
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { check, type Client } from '@/features/works/queries'
import { tidyLine } from '@/features/works/text'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatShortDate } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { REPORT_DETAILS_MAX, REPORT_REASONS } from './schemas'
import type { ReportGroup } from './types'

type TargetType = ReportGroup['target']['type']
type Item = Pick<ReportGroup, 'title' | 'hold' | 'href'>
type Work = { public_hold: boolean; is_hidden: boolean; hidden_reason: string | null }
const holdOf = ({ public_hold, is_hidden, hidden_reason }: Work): Item['hold'] =>
  is_hidden ? (hidden_reason === 'moderation' ? 'moderation' : 'school') : public_hold ? 'public' : null
const GONE: Item = { title: null, hold: null, href: null }

/** Ids travel in the address of the request, and an address has an end. */
const IDS = 100
const chunks = (ids: string[]) =>
  Array.from({ length: Math.ceil(ids.length / IDS) }, (_, i) => ids.slice(i * IDS, (i + 1) * IDS))

/** What the reported things are called. Staff cannot read a draft: a work that its author has taken back has no title. */
async function readItems(supabase: Client, type: TargetType, ids: string[]): Promise<Map<string, Item>> {
  const items = await Promise.all(
    chunks(ids).map(async (some): Promise<[string, Item][]> => {
      switch (type) {
        case 'work': {
          const { data, error } = await supabase
            .from('works')
            .select('id, title, public_hold, is_hidden, hidden_reason')
            .in('id', some)
            .neq('status', 'draft')
          check('reports.works', error)
          return data!.map(({ id, title, ...work }) => [
            id,
            { title, hold: holdOf(work), href: `/teacher/reviews/${id}` },
          ])
        }
        case 'initiative': {
          const { data, error } = await supabase.from('initiatives').select('id, title').in('id', some)
          check('reports.initiatives', error)
          return data!.map(({ id, title }) => [id, { title, hold: null, href: `/teacher/initiatives/${id}` }])
        }
        case 'hackathon': {
          const { data, error } = await supabase.from('hackathons').select('id, title').in('id', some)
          check('reports.hackathons', error)
          return data!.map(({ id, title }) => [id, { title, hold: null, href: `/hackathons/${id}` }])
        }
        // Staff have no page of a team, and an address never leads to a person
        case 'team': {
          const { data, error } = await supabase.from('teams').select('id, name').in('id', some)
          check('reports.teams', error)
          return data!.map(({ id, name }) => [id, { title: name, hold: null, href: null }])
        }
        case 'profile': {
          const { data, error } = await supabase.from('profiles').select('id, display_name').in('id', some)
          check('reports.profiles', error)
          return data!.map(({ id, display_name }) => [id, { title: display_name, hold: null, href: null }])
        }
      }
    }),
  )
  return new Map(items.flat())
}

/** How many things wait for a decision: the number on «Жалобы», also while another view of the hub is open. */
export async function countReported({ schoolId, isSchoolAdmin }: Viewer): Promise<number> {
  if (!isSchoolAdmin || !schoolId) return 0
  const supabase = await createClient()
  const rows = await everyRow('reports.count', (from, to) =>
    supabase
      .from('reports')
      .select('target_type, target_id')
      .eq('school_id', schoolId)
      .eq('status', 'open')
      .order('id')
      .range(from, to),
  )
  return new Set(rows.map((row) => `${row.target_type}:${row.target_id}`)).size
}

/** The newest words as one paragraph. The sheet ends them at 300 characters, a request past the sheet does not. */
function quote(reports: { details: string | null }[]): string | null {
  const words = reports.map(({ details }) => tidyLine(details ?? '')).findLast(Boolean)
  if (!words) return null
  return words.length > REPORT_DETAILS_MAX ? `${[...words].slice(0, REPORT_DETAILS_MAX).join('')}…` : words
}

/** Open reports by item; the one that has waited longest comes first. Empty for everybody but the school_admin. */
export async function getReportQueue(viewer: Viewer, locale: Locale): Promise<ReportGroup[]> {
  const { schoolId, isSchoolAdmin } = viewer
  if (!isSchoolAdmin || !schoolId) return []
  const supabase = await createClient()
  const rows = await everyRow('reports', (from, to) =>
    supabase
      .from('reports')
      .select('target_type, target_id, reason, details, created_at')
      .eq('school_id', schoolId)
      .eq('status', 'open')
      .order('created_at')
      .order('id')
      .range(from, to),
  )
  const groups = Map.groupBy(rows, (row) => `${row.target_type}:${row.target_id}`)
  const targets = [...groups.values()].map(([row]) => ({ type: row!.target_type as TargetType, id: row!.target_id }))
  const items = new Map(
    await Promise.all(
      [...Map.groupBy(targets, ({ type }) => type)].map(
        async ([type, of]) =>
          [
            type,
            await readItems(
              supabase,
              type,
              of.map(({ id }) => id),
            ),
          ] as const,
      ),
    ),
  )
  return targets.map((target) => {
    const reports = groups.get(`${target.type}:${target.id}`)!
    const newest = reports.at(-1)!
    return {
      target,
      ...(items.get(target.type)?.get(target.id) ?? GONE),
      // What hurts somebody comes first, as in the sheet
      reasons: REPORT_REASONS.map((reason) => ({
        reason,
        count: reports.filter((report) => report.reason === reason).length,
      })).filter(({ count }) => count > 0),
      latest: quote(reports),
      date: formatShortDate(newest.created_at, locale),
      seen: newest.created_at,
      since: reports[0]!.created_at,
    }
  })
}
