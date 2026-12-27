// Places 1–3 of a hackathon (P7-S4): what the organiser sends and what comes back. Isomorphic; `finish_hackathon` checks the
// rules again.
import { z } from 'zod'
import type { OrganiserTeam } from './types'

export const PLACES = ['1', '2', '3'] as const
export type Place = (typeof PLACES)[number]
/** The team of each place by its id. A place may stay empty, a team has one place. */
export type Places = Partial<Record<Place, string>>

const team = z.uuid().optional()
export const finishSchema = z.object({
  hackathonId: z.uuid(),
  places: z.strictObject({ '1': team, '2': team, '3': team }).refine((places) => {
    const teams = PLACES.map((place) => places[place]?.toLowerCase()).filter((id) => id !== undefined)
    return new Set(teams).size === teams.length
  }),
})

export type FinishedHackathon = {
  /** Certificates that were issued now: for «Грамоты выданы: {n}» */
  issued: number
  /** All certificates of this hackathon. After a second tap nothing new is issued, and this is the number to show. */
  total: number
  /** Members of teams with final materials who got none, because their school does not confirm them any more (G1) */
  leftOut: number
}

/** The same number before it is done, for the question «Завершить хакатон?» */
export const leftOutOf = (teams: readonly Pick<OrganiserTeam, 'members' | 'size' | 'submittedAt'>[]): number =>
  teams.reduce((sum, { members, size, submittedAt }) => (submittedAt ? sum + members.length - size : sum), 0)
