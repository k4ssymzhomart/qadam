// What a student has reached, for the medals on /me (US-ENG-02). Every query names the viewer or a team of theirs: RLS alone
// would show the staff their whole school. Counts only: no title and no name is read.
import 'server-only'
import type { Viewer } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'
import type { MedalFacts } from './medals'

const LIST = 1000
const COUNT = { count: 'exact', head: true } as const
const check = (scope: string, error: { code: string } | null) => {
  if (error) throw new Error(`${scope}: ${error.code}`)
}

export async function getMedalFacts(viewer: Viewer): Promise<MedalFacts> {
  const supabase = await createClient()
  const [hours, actions, certificates, accepted, memberships] = await Promise.all([
    supabase.from('hours_totals').select('total_hours').eq('user_id', viewer.id).maybeSingle(),
    supabase.from('initiative_signups').select('id', COUNT).eq('user_id', viewer.id).not('confirmed_at', 'is', null),
    supabase.from('certificates').select('id', COUNT).eq('recipient_id', viewer.id).eq('status', 'issued'),
    supabase.from('team_applications').select('id', COUNT).eq('applicant_id', viewer.id).eq('status', 'accepted'),
    supabase
      .from('team_members')
      .select('team_id, teams(team_members(count), hackathon_teams(hackathon_id))')
      .eq('user_id', viewer.id)
      .limit(LIST),
  ])
  check('medals', hours.error ?? actions.error ?? certificates.error ?? accepted.error ?? memberships.error)

  const teams = memberships.data!
  const teamIds = new Set(teams.map((row) => row.team_id))
  const hackathonIds = new Set(teams.flatMap((row) => row.teams?.hackathon_teams?.hackathon_id ?? []))
  const mine = [`author_id.eq.${viewer.id}`, ...(teamIds.size > 0 ? [`team_id.in.(${[...teamIds].join(',')})`] : [])]
  const [submitted, reviewed, handedIn] = await Promise.all([
    // `submitted_at` stays when a work is taken back or returned, and the decisions stay when a work is reopened: what was
    // a first step once is not taken away for a correction.
    supabase.from('works').select('id', COUNT).or(mine.join(',')).not('submitted_at', 'is', null),
    supabase
      .from('work_reviews')
      .select('id, works!inner(id)', COUNT)
      .eq('decision', 'reviewed')
      .or(mine.join(','), { referencedTable: 'works' }),
    // Whether a team has handed in is no column that can be read (P4 G6); the function tells it to the members.
    Promise.all([...hackathonIds].map((id) => supabase.rpc('hackathon_submissions', { p_hackathon_id: id }))),
  ])
  check('medals', submitted.error ?? reviewed.error ?? handedIn.find((answer) => answer.error)?.error ?? null)

  return {
    confirmedActions: actions.count ?? 0,
    confirmedHours: hours.data?.total_hours ?? 0,
    submittedWorks: submitted.count ?? 0,
    reviewedWorks: reviewed.count ?? 0,
    // Who has left a team was accepted all the same.
    inTeam: (accepted.count ?? 0) > 0 || teams.some((row) => (row.teams?.team_members[0]?.count ?? 0) > 1),
    hackathonSubmissions: handedIn.flatMap((answer) => answer.data!).filter((row) => teamIds.has(row.team_id)).length,
    certificates: certificates.count ?? 0,
  }
}
