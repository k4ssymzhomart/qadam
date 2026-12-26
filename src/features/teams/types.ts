// What the teams queries hand to the components. Role titles leave the server raw (a preset key, a word of the seed or a
// student's own text): `roleLabel` turns them into the reader's words.
import type { ArtName } from '@/config/art'
import type { Database } from '@/lib/supabase/types'

export type ApplicationStatus = Database['public']['Enums']['application_status']

export type TeamRole = {
  id: string
  title: string
  /** One line: what this person will do */
  line: string | null
  slots: number
  filled: number
  /** Somebody can still apply for it */
  open: boolean
}

/** docs/02 §5.7.3 */
export type TeamCallItem = {
  id: string
  href: string
  name: string
  /** The places that are free; none while the team takes nobody */
  roles: { title: string; places: number }[]
  members: number
  max: number
  state: 'open' | 'applied' | 'member' | 'closed'
  /** false: it takes nobody now, but it is mine or has my application. Any other team is `closed` then. */
  looking?: false
}

export type TeamMember = {
  id: string
  /** null when the school no longer confirms this account: the row then reads «Участник» */
  name: string | null
  avatar: ArtName | null
  /** «9 класс» */
  grade: string | null
  roleTitle: string | null
  isLead: boolean
  isOwner: boolean
  isMe: boolean
}
export type TeamApplication = {
  id: string
  name: string | null
  avatar: ArtName | null
  grade: string | null
  roleTitle: string | null
  /** Why it can only be declined now, as a key of `errors` */
  blocked: 'application_not_found' | 'team_full' | 'role_full' | null
  message: string | null
  sentAt: string
}

export type TeamPage = {
  id: string
  name: string
  about: string | null
  members: TeamMember[]
  max: number
  roles: TeamRole[]
  isRecruiting: boolean
  /** Open places are left and the team recruits */
  acceptsApplications: boolean
  hackathon: { id: string; title: string; registered: boolean } | null
  /** Registered for a hackathon that has left `registration_open`: nobody joins, leaves or is removed (P4, G4) */
  frozen: boolean
  /** My part in it. `lead` manages applications and roles, `owner` also hands the team over. */
  me: 'none' | 'member' | 'lead' | 'owner'
  /** My newest application; `declined` is shown to nobody else */
  application: { id: string; status: ApplicationStatus } | null
  /** How many of my applications wait anywhere: at 5 the button explains itself */
  pendingCount: number
  /** Works of the team; to others only those the whole school may see, signed with the author's name */
  works: { id: string; title: string }[]
  /** Leads only */
  applications: TeamApplication[]
}
