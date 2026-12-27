// What the showcase hands to its pages (P4-S17…S19). It comes from the `showcase_*` functions alone: no id of a person, no
// mark, no participant, no storage path and no original name of a file unless the author signs publicly with the name.
import type { HackathonCardItem } from '@/features/hackathons/types'
import type { InitiativeDetail } from '@/features/volunteer/queries'
import type { EventCardInitiative } from '@/features/volunteer/types'
import type { WorkCardItem } from '@/features/works/types'

/**
 * An `EventCard` that leads to /explore/initiatives/[id]. The list does not say how many hours an action books, whether
 * there is a waitlist and for which grades it is.
 */
export type PublicInitiativeCard = EventCardInitiative & {
  /** Completed or past: «Акция прошла» */
  over: boolean
}

/** A `HackathonCard` that opens a sheet: guests have no page of a hackathon. */
export type PublicHackathonCard = HackathonCardItem & {
  /** Places 1–3 by the name of the team, once it is finished */
  results: { rank: number; team: string }[]
}

export type ShowcaseList<T> = { items: T[]; more: boolean }
export type Showcase = {
  works: ShowcaseList<WorkCardItem>
  initiatives: ShowcaseList<PublicInitiativeCard>
  hackathons: ShowcaseList<PublicHackathonCard>
}

/**
 * One action in the shape of its page for students, so that `DetailFacts` and `Places` take it as it is. What a guest cannot
 * have (a place, booked hours, the meeting link, a certificate) is null. `state` is one of `open`, `full`, `closed` (the time
 * to sign up has passed) and `past`; whether a full action has a waitlist is not public.
 */
export type PublicInitiative = InitiativeDetail & {
  school: string
  /** Completed or past: «Акция прошла» instead of «Записаться» */
  over: boolean
}
