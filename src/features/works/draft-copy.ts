// What a student has typed and the database does not have yet, kept on this device: the text of step 2 before there is a
// draft, and everything typed while a save failed. It outlives a reload and a phone that closes the tab. Sign-out clears it
// with every other `qadam:` key.
import { z } from 'zod'
import { tidyTags } from './schemas'
import { tidyLine, tidyText } from './text'
import type { WorkFormValues } from './types'

/** Not the reviewer: only `submitWork` stores him. */
export const DRAFT_FIELDS = [
  'type',
  'title',
  'description',
  'subject',
  'tags',
  'links',
  'visibility',
  'authorDisplay',
] as const satisfies (keyof WorkFormValues)[]
export type DraftField = (typeof DRAFT_FIELDS)[number]
export type DraftValues = Pick<WorkFormValues, DraftField>

export const pickFields = (values: DraftValues, fields: readonly DraftField[]): Partial<DraftValues> =>
  Object.fromEntries(fields.map((field) => [field, values[field]]))

/** As the database keeps them: a space at the end of the title is no change */
const STORED: { [Field in DraftField]?: (value: DraftValues[Field]) => unknown } = {
  title: tidyLine,
  description: tidyText,
  tags: tidyTags,
  links: (links) => links.map(({ url }) => url),
}
export function isSame<Field extends DraftField>(field: Field, a: DraftValues[Field], b: DraftValues[Field]): boolean {
  const stored = STORED[field] ?? ((value: DraftValues[Field]) => value)
  return JSON.stringify(stored(a)) === JSON.stringify(stored(b))
}
/** The fields in which one of these versions has something else than `values` */
export const changedFields = (versions: readonly Partial<DraftValues>[], values: DraftValues): DraftField[] =>
  DRAFT_FIELDS.filter((field) => versions.some((one) => field in one && !isSame(field, one[field]!, values[field])))

const Values = z
  .object({
    type: z.enum(['project', 'research']).nullable(),
    title: z.string(),
    description: z.string(),
    subject: z.string(),
    tags: z.array(z.string()),
    links: z.array(z.object({ url: z.string(), label: z.string(), kind: z.enum(['video', 'repo', 'other']) })),
    visibility: z.enum(['private', 'school', 'public']),
    authorDisplay: z.enum(['name', 'pseudonym', 'anonymous']),
  })
  .partial()
const Copy = z.object({
  v: z.literal(1),
  typed: Values,
  /** What the database had in the same fields when they were typed */
  base: Values,
  /** Saves without an answer: any of them may be in the database */
  sent: z.array(Values).default([]),
  /** Titles under which the draft may be in the database although no answer has said so */
  lost: z.array(z.string()),
})
export type DraftCopy = Omit<z.output<typeof Copy>, 'v'>
const NOTHING: DraftCopy = { typed: {}, base: {}, sent: [], lost: [] }

/** A new work has no id yet; one for a hackathon is another form. */
export const copyKey = (id: string | null, hackathonId: string | null): string =>
  `qadam:work:${id ?? (hackathonId ? `new:${hackathonId}` : 'new')}`

export function readCopy(key: string): DraftCopy {
  try {
    return Copy.parse(JSON.parse(localStorage.getItem(key)!))
  } catch {
    return NOTHING // nothing there, or a storage that is blocked
  }
}

type Unsaved = Pick<DraftCopy, 'sent' | 'lost'> & {
  /** What the database had last */
  saved: DraftValues
  values: DraftValues
}
/** Keeps the fields that may differ from what the database has; nothing is left once they are all saved. */
export function writeCopy(key: string, { saved, sent, values, lost }: Unsaved): void {
  const fields = changedFields([saved, ...sent], values)
  try {
    if (fields.length + lost.length === 0) return localStorage.removeItem(key)
    const copy = { v: 1, typed: pickFields(values, fields), base: pickFields(saved, fields), sent, lost }
    localStorage.setItem(key, JSON.stringify(copy))
  } catch {
    /* blocked or full: what is typed lives as long as the page */
  }
}
export function forgetCopy(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    /* blocked: there is none */
  }
}
