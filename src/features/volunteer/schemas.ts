// Input of the volunteering actions (P3 §5.7). Limits mirror the database, which checks every rule again; nothing here
// grants a right.
import { z } from 'zod'
import { categoryKeys } from '@/config/categories'
import { parseAlmatyLocal } from '@/lib/dates'
import type { ActionResult, AppError } from '@/lib/errors'
import type { InitiativeFormat, InitiativeStatus } from './types'

const tidy = (v: string) => v.trim().replace(/\s+/g, ' ')
const text = (min: number, max: number) => z.string().transform(tidy).pipe(z.string().min(min).max(max))
/** An empty field means "not given". */
const optionalText = (max: number) =>
  z
    .string()
    .transform((v) => tidy(v) || null)
    .pipe(z.string().max(max).nullable())
/** The hours of the database keep one decimal; the steppers go by half an hour. */
const halfHours = (min: number, max: number) => z.number().min(min).max(max).multipleOf(0.5)

const id = z.uuid()
const grade = z.number().int().min(5).max(11).nullable()

export const InitiativeId = z.object({ initiativeId: id })
export const JoinInput = z.object({ initiativeId: id, entry: z.enum(['feed', 'detail', 'home']) })
/** Filters as their address, `when=week&spots=free` */
export const FeedAddress = z.object({ query: z.string().max(1000) })
export const CancelInput = z.object({ initiativeId: id, reason: text(3, 300) })
export const DisputeInput = z.object({ signupId: id, message: text(3, 300) })
export const GrantInput = z.object({
  initiativeId: id,
  userId: id,
  /** `datetime-local` in Almaty, as in the grant sheet of the school hub; without it the usual end applies */
  expiresAt: z.string().optional(),
})
export const GrantId = z.object({ grantId: id })
export const ProposalDecision = z.discriminatedUnion('decision', [
  z.object({
    initiativeId: id,
    decision: z.literal('approve'),
    /** `updated_at` of the proposal on the screen: the school gets nothing that this teacher has not seen */
    version: z.string().max(40),
    hours: halfHours(0, 24).optional(),
    adultOnSite: z.boolean().optional(),
    grantOrganizer: z.boolean(),
  }),
  z.object({ initiativeId: id, decision: z.literal('return'), reason: text(3, 300) }),
])

// The builder and the proposal form ------------------------------------------------------------------------------

export const SaveTarget = z.object({
  id: id.optional(),
  /** The id a new action is going to have, the same in every attempt: a lost answer must not leave a second action */
  newId: id.optional(),
  /** `updated_at` of the row the form was opened with; approving a proposal needs it */
  version: z.string().max(40).optional(),
  /** Fields that differ from what the form was opened with; without it all of them are written */
  changed: z.array(z.string()).max(40).optional(),
  intent: z.enum(['draft', 'publish', 'submit']),
})

const common = {
  title: text(3, 120),
  description: z.string().trim().min(10).max(5000),
  category: z.enum(categoryKeys),
  format: z.enum(['offline', 'online', 'hybrid']) satisfies z.ZodType<InitiativeFormat>,
  /** YYYY-MM-DD and HH:MM, as in Almaty */
  date: z.string(),
  startTime: z.string(),
  durationHours: halfHours(0.5, 12),
  location: optionalText(200),
  onlineUrl: optionalText(500),
  offCampus: z.boolean(),
  /** null = no limit */
  capacity: z.number().int().min(1).max(5000).nullable(),
  waitlistEnabled: z.boolean(),
  gradeMin: grade,
  gradeMax: grade,
}
/** Everything a student may send. Unknown keys are dropped, so the fields below never reach the database from here. */
const Proposal = z.object({ ...common, preferredCuratorId: id.nullable() })
const StaffAction = z.object({
  ...common,
  adultOnSite: z.boolean(),
  visibility: z.enum(['school', 'public']),
  partnerId: id.nullable(),
  coordinatorIds: z.array(id).max(3),
  /** Counts for a school_admin or an admin only */
  organizedBySchool: z.boolean(),
})
export type ProposalFormValues = z.input<typeof Proposal>
export type ActionFormValues = z.input<typeof StaffAction>

/** What the row that is being edited adds to the rules; for a new one nothing. */
export type InitiativeRules = {
  published: boolean
  /** A teacher approves this proposal: there is no draft to keep, so the adult is asked for before anything is written */
  approving?: boolean
  registered: number
  now: Date
}

type Checked = Partial<z.output<typeof Proposal> & z.output<typeof StaffAction>>
type Rule = { path: keyof Checked; key: string; values?: Record<string, string> }
const QUARTER = 15 * 60_000

const startOf = (v: Checked) => (v.date && v.startTime ? parseAlmatyLocal(`${v.date}T${v.startTime}`) : null)
const isLink = (url: string) => /^https:\/\//.test(url) && URL.canParse(url)

/** The rules that need more than one field. Fields that are wrong by themselves may be missing here. */
function broken(v: Checked, { published, approving, registered, now }: InitiativeRules): Rule[] {
  const rules: Rule[] = []
  const start = startOf(v)
  if (!start) rules.push({ path: 'date', key: 'volunteer.form.errors.date' })
  // A published action may be running already: its text can still be corrected.
  else if (!published && start.getTime() < now.getTime() + QUARTER)
    rules.push({ path: 'date', key: 'volunteer.form.errors.future' })
  if (v.format && v.format !== 'online' && v.location === null)
    rules.push({ path: 'location', key: 'volunteer.form.errors.location' })
  if (v.format && v.format !== 'offline' && v.onlineUrl !== undefined && !isLink(v.onlineUrl ?? ''))
    rules.push({ path: 'onlineUrl', key: 'volunteer.form.errors.url' })
  if (v.capacity && v.capacity < registered)
    rules.push({ path: 'capacity', key: 'volunteer.form.errors.capacity', values: { n: String(registered) } })
  if (v.gradeMin && v.gradeMax && v.gradeMin > v.gradeMax)
    rules.push({ path: 'gradeMax', key: 'volunteer.form.errors.grades' })
  // The database checks this one while publishing, so a draft may wait for it; a published action may not lose it.
  if ((published || approving) && v.offCampus && v.format !== 'online' && v.adultOnSite === false)
    rules.push({ path: 'adultOnSite', key: 'errors.adult_on_site_required' })
  return rules
}

const rulesOf = (rules: InitiativeRules) =>
  [
    (v: Checked, ctx: { addIssue: (issue: z.core.$ZodRawIssue) => void }) => {
      for (const { path, ...params } of broken(v, rules))
        ctx.addIssue({ code: 'custom', path: [path], params, input: undefined, message: params.key })
    },
    // By default zod skips this while a field is wrong, and the form would name its mistakes in two rounds.
    { when: ({ value }: { value: unknown }) => typeof value === 'object' && value !== null },
  ] as const

/** The description, cut between two words to what the feed and the search keep. */
export function summarise(description: string, max = 280): string {
  const line = tidy(description)
  if (line.length <= max) return line
  const end = line.lastIndexOf(' ', max)
  return end > 0 ? line.slice(0, end) : [...line].slice(0, max).join('')
}

/** What the database stores; a field that the format hides is empty. */
function derive<T extends z.output<z.ZodObject<typeof common>>>(v: T) {
  const start = startOf(v)!
  return {
    ...v,
    location: v.format === 'online' ? null : v.location,
    onlineUrl: v.format === 'offline' ? null : v.onlineUrl,
    offCampus: v.format !== 'online' && v.offCampus,
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + v.durationHours * 3_600_000).toISOString(),
    summary: summarise(v.description),
  }
}

/** The form of a student: `/volunteer/new` */
export const proposalInput = (rules: InitiativeRules) => Proposal.superRefine(...rulesOf(rules)).transform(derive)
/** The form of the school: `/teacher/initiatives/new` and `?mode=edit` */
export const actionInput = (rules: InitiativeRules) =>
  StaffAction.superRefine(...rulesOf(rules)).transform((v) => {
    const action = derive(v)
    return { ...action, adultOnSite: action.offCampus && action.adultOnSite }
  })
export type ProposalInput = z.output<ReturnType<typeof proposalInput>>
export type ActionInput = z.output<ReturnType<typeof actionInput>>

/** Copy for a field that is wrong by itself; the other fields are switches and lists that cannot be mistyped. */
export const FIELD_ERRORS: Readonly<Record<string, string>> = {
  title: 'volunteer.form.errors.title',
  description: 'volunteer.form.errors.description',
  category: 'volunteer.form.errors.category',
  durationHours: 'volunteer.form.errors.duration',
  capacity: 'volunteer.form.errors.capacityRange',
  coordinatorIds: 'volunteer.form.errors.coordinators',
}

/** `values` fill the copy («Мест не меньше, чем уже записалось: {n}»). */
export type FieldProblem = AppError & { values?: Record<string, string> }
/** A refused form: the topmost wrong field is the error itself, the other ones follow in `more`. */
export type FormError = FieldProblem & { more?: FieldProblem[] }
export type SavedInitiative = {
  id: string
  status: InitiativeStatus
  /** Chosen coordinators who got no grant (left the school meanwhile); the action itself is published */
  coordinatorsFailed: number
}
/** `draftId`: everything is saved, only publishing or sending failed. The next attempt passes it as `id`. */
export type DecisionResult =
  ActionResult<{ status: InitiativeStatus; grantFailed: boolean }> | { ok: false; error: FormError; version?: string }
export type SaveResult = ActionResult<SavedInitiative> | { ok: false; error: FormError; draftId?: string }
