// What the volunteering queries hand to the components. The server formats every date and number (docs/03 §10.4), so
// the client components only see strings.
import type { Category } from '@/config/categories'
import type { Database } from '@/lib/supabase/types'

type Enums = Database['public']['Enums']
export type InitiativeFormat = Enums['initiative_format']
export type InitiativeStatus = Enums['initiative_status']
export type InitiativeVisibility = Enums['visibility']
export type SignupStatus = Enums['signup_status']

export type JoinState =
  | 'open'
  | 'waitlist'
  | 'full'
  | 'unconfirmed'
  | 'registered'
  | 'waitlisted'
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'ineligible'
  | 'past'
  | 'closed'
  | 'ownPending'
  | 'ownDraft'

/** docs/02 §5.7.1. `closed` covers sign-up closed and past actions; the words come from the caller's state. */
export type EventCardViewer =
  'none' | 'unconfirmed' | 'registered' | 'waitlisted' | 'pending' | 'confirmed' | 'cancelled' | 'ineligible' | 'closed'

/** Never a student's name (P3-S8): `student` carries only the curator. */
export type OrganiserLine =
  | { kind: 'school'; name: string }
  | { kind: 'student'; curator: string | null }
  | { kind: 'person'; name: string }
  | { kind: 'none' }

export type EventCardInitiative = {
  id: string
  href: string
  title: string
  category: Category
  format: InitiativeFormat
  /** «сб, 19 дек., 10:00» */
  dateLabel: string
  /** For `compact`: «19» over «дек.» */
  day: string
  month: string
  /** «10:00» */
  timeLabel: string
  /** Starts today in Almaty: the registered card adds «Мой QR» */
  isToday: boolean
  /** Formatted number, or null when the action books no hours */
  hoursLabel: string | null
  capacity: number | null
  taken: number
  waitlistEnabled: boolean
  organiser: OrganiserLine
  gradeMin: number | null
  gradeMax: number | null
}

export type EventCardItem = {
  initiative: EventCardInitiative
  viewer: EventCardViewer
  /** «Место в очереди: {n}» */
  waitlistPosition: number | null
  /** An action of mine at the same time: joining this one asks first (docs/01 §7.2) */
  overlapTitle?: string | null
}

export type JoinResult = { status: SignupStatus; position: number | null }
export type JoinEntry = 'feed' | 'detail' | 'home'

/** A person offered in a picker. `name` is what this viewer may see. */
export type PersonOption = { id: string; name: string; meta: string | null }
export type PartnerOption = { id: string; name: string }

/** What «Одобрить» decides about */
export type ProposalTerms = {
  id: string
  /** `updated_at` of what is on the screen: another one means that somebody has changed it */
  version: string
  /** «Часов за участие» in the approve sheet starts here */
  durationHours: number
  /** Off campus and not online: «Взрослый будет на месте» has to be ticked */
  needsAdult: boolean
  adultOnSite: boolean
  /** Its day has begun: it can only get a new one or go back */
  passed: boolean
}
