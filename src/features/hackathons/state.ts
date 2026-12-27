// What /hackathons/[id] offers this viewer now (P4 §6). Pure; the RPCs check the same rules once more.
import type { HackathonStage, HackathonStatus, HackathonViewState, OrganiserStatus, TimeLeft } from './types'

export type HackathonStateInput = {
  status: HackathonStatus
  registrationOpensAt: string | null
  registrationClosesAt: string | null
  submissionDeadline: string | null
  endsAt: string
  /** A confirmed student of this school */
  eligible: boolean
  /** A student of this school whom it has not confirmed */
  unconfirmed: boolean
  /** My team in this hackathon */
  registered: { isLead: boolean; submittedAt: string | null } | null
  /** Teams I lead that are not registered anywhere */
  led: readonly { size: number }[]
  minTeamSize: number
  maxTeamSize: number
  maxTeams: number | null
  /** Teams registered so far */
  teams: number
  hasCertificate: boolean
  now: Date
}

const time = (at: string) => Date.parse(at)

/** Materials are taken until their deadline; without one, until the end. */
export const closesAt = (h: { submission_deadline: string | null; ends_at: string }) =>
  h.submission_deadline ?? h.ends_at
/** While the hackathon runs. The database would take them during the registration too. */
export const takesMaterials = (h: { status: HackathonStatus; submission_deadline: string | null; ends_at: string }) =>
  h.status === 'in_progress' && Date.now() <= time(closesAt(h))

export const teamFits = (size: number, min: number, max: number): boolean => size >= min && size <= max

type RegistrationWindow = Pick<HackathonStateInput, 'registrationOpensAt' | 'registrationClosesAt' | 'now'>
function registrationWindow({ registrationOpensAt: opens, registrationClosesAt: closes, now }: RegistrationWindow) {
  if (closes !== null && now.getTime() >= time(closes)) return 'over'
  return opens !== null && now.getTime() < time(opens) ? 'ahead' : 'open'
}

/** The pill: outside its window the registration is not open, although the organiser has opened it. */
export const shownStatus = (input: RegistrationWindow & { status: HackathonStatus }): HackathonStatus =>
  input.status === 'registration_open' && registrationWindow(input) !== 'open' ? 'announced' : input.status

/** What a confirmed student of the school can still do something with, now or later */
const GOES_ON: readonly HackathonViewState[] = ['soon', 'buildTeam', 'register', 'sizeHint', 'registered', 'upload']

export function hackathonViewState(input: HackathonStateInput): HackathonViewState {
  if (!input.eligible && !input.unconfirmed && !input.registered) return 'readOnly'
  const state = stateOfStudent(input)
  // «Участвовать можно, когда школа подтвердит тебя» only as long as that is so; after that they read what the others do.
  return input.unconfirmed && GOES_ON.includes(state) ? 'readOnly' : state
}

function stateOfStudent(input: HackathonStateInput): HackathonViewState {
  const { registered, led, minTeamSize, maxTeamSize, maxTeams } = input
  const now = input.now.getTime()
  switch (input.status) {
    case 'announced':
      return 'soon'
    case 'registration_open': {
      if (registered) return 'registered'
      const registration = registrationWindow(input)
      if (registration === 'over' || (maxTeams !== null && input.teams >= maxTeams)) return 'registrationClosed'
      if (registration === 'ahead') return 'soon'
      if (led.some(({ size }) => teamFits(size, minTeamSize, maxTeamSize))) return 'register'
      return led.length > 0 ? 'sizeHint' : 'buildTeam'
    }
    case 'in_progress':
      if (!registered) return 'running'
      if (registered.submittedAt) return 'submitted'
      return now > time(input.submissionDeadline ?? input.endsAt) ? 'submissionClosed' : 'upload'
    case 'judging':
      return 'judging'
    case 'finished':
      return input.hasCertificate ? 'certificate' : 'results'
  }
}

const NEXT: Record<HackathonStatus, OrganiserStatus | null> = {
  announced: 'registration_open',
  registration_open: 'in_progress',
  in_progress: 'judging',
  judging: null, // «Завершить и выдать грамоты» is P7
  finished: null,
}
/** The organiser goes one step forward at a time. */
export const nextOrganiserStatus = (status: HackathonStatus): OrganiserStatus | null => NEXT[status]

/** null when it is over or was never set. A minute that has begun counts as a whole one. */
export function deadlineLeft(deadline: string | null, now: Date): TimeLeft | null {
  if (deadline === null) return null
  const minutes = Math.ceil((time(deadline) - now.getTime()) / 60_000)
  if (!(minutes > 0)) return null
  return { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60), minutes: minutes % 60 }
}

/** «Этапы»: the time of each stage and where the hackathon stands. The results have no time of their own. */
export function hackathonStages(input: {
  status: HackathonStatus
  registrationOpensAt: string | null
  registrationClosesAt: string | null
  startsAt: string
  endsAt: string
  submissionDeadline: string | null
  now: Date
}): { key: HackathonStage['key']; at: string | null; state: HackathonStage['state'] }[] {
  const { status, registrationOpensAt: opens, registrationClosesAt: closes, startsAt } = input
  const now = input.now.getTime()
  const deadline = input.submissionDeadline ?? input.endsAt
  const step = ['announced', 'registration_open', 'in_progress', 'judging', 'finished'].indexOf(status)
  /** `current` is the step in which the stage goes on, from `from` until `until` */
  const stateOf = (current: number, from: string | null, until: string | null): HackathonStage['state'] => {
    if (step !== current) return step > current ? 'done' : 'next'
    if (from !== null && now < time(from)) return 'next'
    return until !== null && now > time(until) ? 'done' : 'now'
  }
  return [
    { key: 'registration', at: closes, state: stateOf(1, opens, closes) },
    { key: 'start', at: startsAt, state: step >= 2 ? 'done' : 'next' },
    { key: 'deadline', at: deadline, state: stateOf(2, null, deadline) },
    { key: 'results', at: null, state: stateOf(3, null, null) },
  ]
}
