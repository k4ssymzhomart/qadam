// Small decisions of the hackathon pages, pure and the same on the server and in the browser.
import { roleHome } from '@/lib/auth/routes'
import type { Viewer } from '@/lib/auth/viewer'
import type { TimeLeft } from './types'

export const TEACHER_HACKATHONS = '/teacher/hackathons'
export const NEW_HACKATHON = `${TEACHER_HACKATHONS}?new=1`
export const editHackathon = (id: string) => `${TEACHER_HACKATHONS}?edit=${id}`
export const hackathonHref = (id: string) => `/hackathons/${id}`

/** The list behind a hackathon. The committee and the admin have none, so they go home. */
export function hackathonsList(viewer: Pick<Viewer, 'role' | 'isStaff' | 'onboarded'>): string {
  if (viewer.role === 'student') return '/hackathons'
  return viewer.isStaff ? TEACHER_HACKATHONS : roleHome(viewer)
}

/** «2–5», or «3» when there is no choice */
export const sizeRange = ({ min, max }: { min: number; max: number }): string =>
  min === max ? String(min) : `${min}–${max}`

type Sized = { id: string; size: number }
/** Of the teams I lead: the one that needs the fewest changes to take part, and in which direction */
export function nearestTeam<T extends Sized>(
  teams: readonly T[],
  { min, max }: { min: number; max: number },
): { team: T; over: boolean } | null {
  const off = ({ size }: Sized) => (size < min ? min - size : Math.max(0, size - max))
  const team = teams.toSorted((a, b) => off(a) - off(b))[0]
  return team ? { team, over: team.size > max } : null
}

const inMinutes = ({ days, hours, minutes }: TimeLeft) => (days * 24 + hours) * 60 + minutes

/** What is left of `start` after `elapsedMs`; null when it is over. */
export function timeLeftAfter(start: TimeLeft, elapsedMs: number): TimeLeft | null {
  const left = inMinutes(start) - Math.floor(Math.max(0, elapsedMs) / 60_000)
  return left > 0 ? { days: Math.floor(left / 1440), hours: Math.floor((left % 1440) / 60), minutes: left % 60 } : null
}
