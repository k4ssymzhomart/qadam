// Milestone medals (US-ENG-02, docs/01 §9.3). Pure: the facts come from `getMedalFacts()`. No medal is stored, it is what the
// confirmed facts say. Signups, logins and time in the app earn nothing, so none of them is among the facts.
import type { ArtName } from '@/config/art'

export type MedalFacts = {
  /** Actions where a curator has confirmed the attendance. A signup or a mark that still waits is not one. */
  confirmedActions: number
  /** Confirmed hours of all years, corrections included */
  confirmedHours: number
  /** Works of mine and of my teams that were sent to a teacher */
  submittedWorks: number
  /** … and that a teacher has accepted */
  reviewedWorks: number
  /** Accepted into a team, or somebody has joined mine */
  inTeam: boolean
  /** Final materials that my teams have handed in at hackathons */
  hackathonSubmissions: number
  /** Certificates that are valid today */
  certificates: number
}

type Rule = { key: string; art: ArtName; earned: (facts: MedalFacts) => boolean }

/** In the order of docs/01 §9.3. A key is also the end of its text, `home.medal.<key>`. */
const RULES = [
  { key: 'firstStep', art: 'medal', earned: (facts) => facts.confirmedActions >= 1 },
  { key: 'hours10', art: 'medal-check', earned: (facts) => facts.confirmedHours >= 10 },
  { key: 'hours25', art: 'medal-star', earned: (facts) => facts.confirmedHours >= 25 },
  { key: 'hours50', art: 'rosette', earned: (facts) => facts.confirmedHours >= 50 },
  { key: 'hours100', art: 'crown', earned: (facts) => facts.confirmedHours >= 100 },
  { key: 'sent', art: 'document', earned: (facts) => facts.submittedWorks >= 1 },
  { key: 'reviewed', art: 'badge', earned: (facts) => facts.reviewedWorks >= 1 },
  { key: 'inTeam', art: 'puzzle', earned: (facts) => facts.inTeam },
  { key: 'hackathon', art: 'trophy', earned: (facts) => facts.hackathonSubmissions >= 1 },
  { key: 'firstCertificate', art: 'gem', earned: (facts) => facts.certificates >= 1 },
] as const satisfies readonly Rule[]

export type MedalKey = (typeof RULES)[number]['key']
export type Medal = { key: MedalKey; art: ArtName; earned: boolean }

/** All ten medals, and the next one: the first in this order that is not reached yet, null when all are. */
export function medalsFrom(facts: MedalFacts): { medals: Medal[]; next: MedalKey | null } {
  const medals = RULES.map(({ key, art, earned }) => ({ key, art, earned: earned(facts) }))
  return { medals, next: medals.find((medal) => !medal.earned)?.key ?? null }
}
