// What the hackathon queries hand to the components. The server formats every date and time in Almaty time.
import type { ArtName } from '@/config/art'
import type { WorkFileItem, WorkLink } from '@/features/works/types'
import type { Database } from '@/lib/supabase/types'

type Enums = Database['public']['Enums']
export type HackathonStatus = Enums['hackathon_status']
/** The steps an organiser takes in P4; `finished` belongs to P7 (`finish_hackathon`). */
export type OrganiserStatus = Extract<HackathonStatus, 'registration_open' | 'in_progress' | 'judging'>

export type PartnerItem = { name: string; sealUrl: string | null }

/** docs/02 §5.7.4 */
export type HackathonCardItem = {
  id: string
  href: string
  title: string
  summary: string | null
  status: HackathonStatus
  /** «20–21 дек.» */
  dates: string
  /** null on the showcase: the public function does not return it (P7) */
  teamSize: { min: number; max: number } | null
  /** «18 дек., 18:00», only while it is ahead */
  registrationUntil: string | null
  partners: PartnerItem[]
  teams: number | null
}

/** The ink action of /hackathons/[id] (`hackathonViewState`) */
export type HackathonViewState =
  /** Announcement only: another school, staff, an account the school has not confirmed */
  | 'readOnly'
  /** Announced, or the registration window has not opened yet */
  | 'soon'
  | 'buildTeam'
  | 'register'
  /** A team I lead, too small or too big */
  | 'sizeHint'
  | 'registrationClosed'
  | 'registered'
  | 'upload'
  | 'submitted'
  | 'submissionClosed'
  /** It runs without me */
  | 'running'
  | 'judging'
  | 'certificate'
  | 'results'

export type HackathonStage = {
  key: 'registration' | 'start' | 'deadline' | 'results'
  /** null: no date yet (results) */
  date: string | null
  state: 'done' | 'now' | 'next'
}
/** `name` is null for somebody whom the school has removed: nobody may read it any more. */
export type TeamPerson = { name: string | null; avatar: ArtName | null }
export type MyHackathonTeam = {
  id: string
  name: string
  isLead: boolean
  members: TeamPerson[]
  /** «20 дек., 17:42», or null before the final materials */
  submittedAt: string | null
}
/** A team I lead that is not registered anywhere yet */
export type LedTeam = { id: string; name: string; members: TeamPerson[]; size: number; fits: boolean }

export type OrganiserTeam = {
  id: string
  name: string
  members: { name: string | null; grade: string | null }[]
  /** Without those whom the school does not confirm any more: they are in `members`, with no name */
  size: number
  registeredAt: string
  submittedAt: string | null
  belowMin: boolean
  /** The work with the final materials, with original file names */
  submission: { workId: string; description: string; files: WorkFileItem[]; links: WorkLink[] } | null
}
export type OrganiserView = {
  teams: OrganiserTeam[]
  next: OrganiserStatus | null
}

/** «До дедлайна {time}» */
export type TimeLeft = { days: number; hours: number; minutes: number }

export type HackathonPage = {
  id: string
  title: string
  summary: string | null
  description: string | null
  status: HackathonStatus
  /** For the pill: `announced` while the registration is outside its window, also for the organisers (`shownStatus`) */
  shownStatus: HackathonStatus
  dates: string
  teamSize: { min: number; max: number }
  maxTeams: number | null
  teams: number
  partners: PartnerItem[]
  stages: HackathonStage[]
  state: HackathonViewState
  /** Only while it is ahead, like `registrationUntil` */
  registrationFrom: string | null
  registrationUntil: string | null
  /** «21 дек., 18:00» */
  submitUntil: string | null
  /** Only while the materials are taken */
  timeLeft: TimeLeft | null
  /** The school of the viewer, also while it has not confirmed them yet */
  ownSchool: boolean
  myTeam: MyHackathonTeam | null
  ledTeams: LedTeam[]
  /** Ranks by the team's name, once P7 has written them */
  results: { rank: number; team: string }[]
  /** Verified staff of the school or the admin; decided on the server */
  organiser: OrganiserView | null
}

/** One row of /teacher/hackathons */
export type TeacherHackathon = {
  id: string
  href: string
  title: string
  status: HackathonStatus
  dates: string
  teams: number
}
/** Wall-clock times of Almaty as DateTimeField holds them: `2026-12-20T10:00` */
export type HackathonFormValues = {
  id: string | null
  title: string
  summary: string
  description: string
  registrationOpensAt: string
  registrationClosesAt: string
  startsAt: string
  endsAt: string
  submissionDeadline: string
  minTeamSize: number
  maxTeamSize: number
  maxTeams: number | null
  partnerId: string | null
  visibility: 'school' | 'public'
}
