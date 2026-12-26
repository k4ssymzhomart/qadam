// What the reader may do with a team now (docs/02 §7.12). The database decides again whatever is pressed.
import { PENDING_APPLICATIONS_MAX } from '@/config/limits'
import type { TeamPage } from './types'

/** The segment «Команды», as `projectsHref` writes it */
export const TEAMS_LIST = '/projects?seg=teams'

export type TeamState = 'apply' | 'limit' | 'pending' | 'declined' | 'closed' | 'member' | 'lead' | 'owner'

/** A withdrawn application counts as none, and so does the accepted one of somebody who has left the team since. */
export function teamState({
  me,
  application,
  acceptsApplications,
  pendingCount,
}: Pick<TeamPage, 'me' | 'application' | 'acceptsApplications' | 'pendingCount'>): TeamState {
  if (me !== 'none') return me
  if (application?.status === 'pending' || application?.status === 'declined') return application.status
  if (!acceptsApplications) return 'closed'
  return pendingCount >= PENDING_APPLICATIONS_MAX ? 'limit' : 'apply'
}
