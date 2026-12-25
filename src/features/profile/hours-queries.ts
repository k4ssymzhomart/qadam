// Volunteer hours for /home and /me (US-VOL-14), and the actions a coordinator can mark right now.
import 'server-only'
import type { ScanTarget } from '@/features/attendance/types'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDate, formatNumber, formatTime } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { summarizeHours, type HoursRow, type HoursSummary } from './hours'

const HOUR = 3_600_000
const LIST = 1000
const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}

type Client = Awaited<ReturnType<typeof createClient>>
/**
 * The hours a curator set for me, by signup, where they differ from the action's. No column to select: the row is also
 * read by coordinators, who may not see them (P3 gap G7).
 */
async function getMyOwnHours(supabase: Client): Promise<Map<string, number | null>> {
  const { data, error } = await supabase.rpc('signup_details')
  check('signup details', error)
  return new Map(data!.map((s) => [s.signup_id, s.hours]))
}

export type MyHours = HoursSummary & {
  /** Confirmed actions and valid certificates, for the other numbers of the card */
  actions: number
  certificates: number
}

export async function getHoursSummary(viewer: Viewer, now = new Date()): Promise<MyHours> {
  const supabase = await createClient()
  const [ledger, signups, certificates, ownHours] = await Promise.all([
    supabase
      .from('hours_ledger')
      .select('hours, created_at, initiatives(starts_at)')
      .eq('user_id', viewer.id)
      .limit(LIST),
    supabase
      .from('initiative_signups')
      .select('id, status, confirmed_at, initiatives(hours_awarded)')
      .eq('user_id', viewer.id)
      .eq('status', 'attended')
      .limit(LIST),
    supabase
      .from('certificates')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', viewer.id)
      .eq('status', 'issued'),
    getMyOwnHours(supabase),
  ])
  check('hours', ledger.error ?? signups.error ?? certificates.error)
  return {
    ...summarizeHours({
      ledger: ledger.data!.map((l) => ({
        hours: l.hours,
        createdAt: l.created_at,
        startsAt: l.initiatives?.starts_at ?? null,
      })),
      signups: signups.data!.map((s) => ({
        status: s.status,
        confirmedAt: s.confirmed_at,
        hours: ownHours.get(s.id) ?? null,
        hoursAwarded: s.initiatives?.hours_awarded ?? 0,
      })),
      now,
    }),
    actions: signups.data!.filter((s) => s.confirmed_at).length,
    certificates: certificates.count ?? 0,
  }
}

/** Every action I was at, the latest first. */
export async function getHoursHistory(viewer: Viewer, locale: Locale): Promise<HoursRow[]> {
  const supabase = await createClient()
  const [signups, ledger, certificates, ownHours] = await Promise.all([
    supabase
      .from('initiative_signups')
      .select(
        `id, initiative_id, attended_at, confirmed_at, disputed_at,
         initiatives(title, starts_at, curator_label, organizer_label, proposed_by_student, hours_awarded)`,
      )
      .eq('user_id', viewer.id)
      .eq('status', 'attended')
      .limit(LIST),
    supabase.from('hours_ledger').select('initiative_id, hours').eq('user_id', viewer.id).limit(LIST),
    supabase
      .from('certificates')
      .select('signup_id, title')
      .eq('recipient_id', viewer.id)
      .not('signup_id', 'is', null)
      .limit(LIST),
    getMyOwnHours(supabase),
  ])
  check('hours history', signups.error ?? ledger.error ?? certificates.error)

  // The booking and its corrections together, so that the rows add up to the total above them.
  const booked = new Map<string, number>()
  for (const { initiative_id: id, hours } of ledger.data!) if (id) booked.set(id, (booked.get(id) ?? 0) + hours)
  const titles = new Map(certificates.data!.map((c) => [c.signup_id, c.title]))

  return signups
    .data!.map((s) => {
      const action = s.initiatives
      const confirmed = s.confirmed_at !== null
      const hours = confirmed ? (booked.get(s.initiative_id) ?? 0) : (ownHours.get(s.id) ?? action?.hours_awarded ?? 0)
      const at = Date.parse(action?.starts_at ?? s.attended_at ?? '') || 0
      const row: HoursRow = {
        signupId: s.id,
        title: action?.title ?? titles.get(s.id) ?? null,
        dateLabel: formatDate(at, locale),
        hoursLabel: hours > 0 ? formatNumber(hours, locale) : null,
        confirmed,
        curator: action?.curator_label ?? (action?.proposed_by_student ? null : (action?.organizer_label ?? null)),
        canReport: confirmed && s.disputed_at === null,
        reported: s.disputed_at !== null,
      }
      return { row, at }
    })
    .sort((a, b) => b.at - a.at)
    .map(({ row }) => row)
}

/** The actions in their scanning window (1 h before the start until 6 h after the end) that my live grants cover. */
export async function getLiveScanTargets(viewer: Viewer, locale: Locale, now = new Date()): Promise<ScanTarget[]> {
  const of = (scope: 'initiative' | 'school') => viewer.liveGrants.filter((g) => g.scope === scope).map((g) => g.id)
  const [actions, schools] = [of('initiative'), of('school')]
  if (actions.length + schools.length === 0) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('initiatives')
    .select('id, title, starts_at, ends_at, location')
    .eq('status', 'published')
    .lte('starts_at', new Date(now.getTime() + HOUR).toISOString())
    .gte('ends_at', new Date(now.getTime() - 6 * HOUR).toISOString())
    .or(`id.in.(${actions.join(',')}),school_id.in.(${schools.join(',')})`)
    .order('starts_at')
    .limit(LIST)
  check('scan targets', error)
  return data!.map((i) => ({
    id: i.id,
    title: i.title,
    timeLabel: `${formatTime(i.starts_at, locale)}–${formatTime(i.ends_at, locale)}`,
    location: i.location,
  }))
}
