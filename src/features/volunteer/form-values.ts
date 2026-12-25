// What the form of an action knows without the server. The rules themselves are in `schemas.ts`.
import type { Category } from '@/config/categories'
import type { ActionFormValues, ProposalFormValues } from './schemas'
import type { InitiativeStatus } from './types'

/** Both forms hold every field; the server drops the ones a student may not set. */
export type FormValues = Omit<ActionFormValues & ProposalFormValues, 'category'> & { category: Category | null }
export type FormField = keyof FormValues

/** Input of `organiserLine`, apart from the switch «Организатор: школа» that the form itself holds */
export type FormOrganiser = {
  schoolName: string | null
  proposedByStudent: boolean
  curatorLabel: string | null
  organizerLabel: string | null
}

export const MAX_COORDINATORS = 3
export const GRADES = [5, 6, 7, 8, 9, 10, 11] as const

export const NEW_ACTION: FormValues = {
  title: '',
  description: '',
  category: null,
  format: 'offline',
  date: '',
  startTime: '',
  durationHours: 3,
  location: '',
  onlineUrl: '',
  offCampus: false,
  adultOnSite: false,
  capacity: 30,
  waitlistEnabled: true,
  gradeMin: null,
  gradeMax: null,
  visibility: 'school',
  partnerId: null,
  preferredCuratorId: null,
  coordinatorIds: [],
  organizedBySchool: false,
}

/** Top to bottom, for the list of wrong fields */
export const FIELD_ORDER: readonly FormField[] = [
  'title',
  'description',
  'category',
  'format',
  'date',
  'startTime',
  'durationHours',
  'offCampus',
  'location',
  'adultOnSite',
  'onlineUrl',
  'capacity',
  'waitlistEnabled',
  'gradeMin',
  'gradeMax',
  'preferredCuratorId',
  'visibility',
  'coordinatorIds',
  'partnerId',
  'organizedBySchool',
]

/** Fields that the format or another field makes pointless */
export function shownFields(v: Pick<FormValues, 'format' | 'offCampus' | 'capacity'>) {
  const onSite = v.format !== 'online'
  return {
    place: onSite,
    link: v.format !== 'offline',
    adult: onSite && v.offCampus,
    waitlist: v.capacity !== null,
  }
}

/** A hidden field is sent empty, or a mistake left in it would stop the form without a place to correct it. */
export function payloadOf(v: FormValues): FormValues {
  const shown = shownFields(v)
  return {
    ...v,
    location: shown.place ? v.location : '',
    offCampus: shown.place && v.offCampus,
    adultOnSite: shown.adult && v.adultOnSite,
    onlineUrl: shown.link ? v.onlineUrl : '',
  }
}

export const sameValues = (a: FormValues, b: FormValues) =>
  JSON.stringify(payloadOf(a)) === JSON.stringify(payloadOf(b))

const FIELDS = Object.keys(NEW_ACTION) as FormField[]
const differ = (a: FormValues, b: FormValues) => (field: FormField) =>
  JSON.stringify(a[field]) !== JSON.stringify(b[field])
/** The fields this person has changed: only these are written (R2) */
export const changedFields = (before: FormValues, after: FormValues): FormField[] =>
  FIELDS.filter(differ(payloadOf(before), payloadOf(after)))

/** Somebody else has saved the action meanwhile: their version, with what this person typed on top of it. */
export function rebase(before: FormValues, mine: FormValues, theirs: FormValues): FormValues {
  const typed = FIELDS.filter(differ(before, mine)).map((field) => [field, mine[field]])
  return { ...theirs, ...(Object.fromEntries(typed) as Partial<FormValues>) }
}

const ANNOUNCED = ['date', 'startTime', 'durationHours', 'location', 'onlineUrl'] as const
/** Everybody who signed up hears about such a change: the trigger `initiatives_after_change` watches the same columns. */
export function isAnnounced(before: FormValues, after: FormValues): boolean {
  const [a, b] = [payloadOf(before), payloadOf(after)]
  return ANNOUNCED.some((field) => String(a[field]).trim() !== String(b[field]).trim())
}

/** What the two buttons do. A proposal that waits for its teacher is only corrected by its author. */
export function formSteps(audience: 'student' | 'staff', status: InitiativeStatus | null) {
  const waiting = status === 'pending_approval'
  if (status === 'published' || (waiting && audience === 'student'))
    return { primary: 'save', secondary: null } as const
  if (waiting) return { primary: 'approve', secondary: 'save' } as const
  return { primary: audience === 'student' ? 'send' : 'publish', secondary: 'draft' } as const
}
