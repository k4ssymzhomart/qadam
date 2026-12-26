// Input of the actions on hackathons (P4 §5.5) and the check of the organiser's form, the same in the browser and on the
// server. Times are read on the clock of Almaty, wherever the teacher's laptop thinks it is.
import { z } from 'zod'
import { addErrors, errorsOf, type FieldErrors } from '@/features/works/field-errors'
import { draftVersion } from '@/features/works/schemas'
import { fits, tidyLine, tidyText } from '@/features/works/text'
import type { HackathonFormValues, OrganiserStatus } from './types'

export const HACKATHON_TITLE = { min: 3, max: 140 } as const
export const HACKATHON_SUMMARY_MAX = 280
export const HACKATHON_DESCRIPTION_MAX = 8000
/** People in a team */
export const TEAM_SIZE = { min: 1, max: 10 } as const
export const TEAMS_MAX = 1000

const id = z.uuid()

/** `2026-12-20T10:00`, as DateTimeField holds it, with the offset of Almaty; null for a time that no clock shows. */
export function almatyIso(local: string): string | null {
  if (!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(local)) return null
  const time = Date.parse(`${local}Z`)
  // 31 February would roll over into March.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(local) ? `${local}:00+05:00` : null
}

type Checked = Omit<HackathonFormValues, 'id' | 'partnerId' | 'visibility'>
type ErrorField = keyof Checked

const wrongDate = (local: string, required = false) =>
  (local ? almatyIso(local) === null : required) && 'hackathons.builder.errDate'
const wrongSize = (size: number) =>
  !(Number.isInteger(size) && size >= TEAM_SIZE.min && size <= TEAM_SIZE.max) && 'hackathons.builder.errSize'

/** Everything that is wrong at once, top to bottom. */
export function checkHackathon(v: Checked): FieldErrors<ErrorField> {
  // Wall-clock times compare like text; a wrong one is out of the comparison.
  const at = (local: string) => (almatyIso(local) ? local : '')
  const [opens, closes, start, end, due] = [
    v.registrationOpensAt,
    v.registrationClosesAt,
    v.startsAt,
    v.endsAt,
    v.submissionDeadline,
  ].map(at) as [string, string, string, string, string]

  return errorsOf({
    title: !fits(tidyLine(v.title), HACKATHON_TITLE.min, HACKATHON_TITLE.max) && 'hackathons.builder.errTitle',
    summary: tidyLine(v.summary).length > HACKATHON_SUMMARY_MAX && 'hackathons.builder.errSummary',
    description: tidyText(v.description).length > HACKATHON_DESCRIPTION_MAX && 'hackathons.builder.errDescription',
    registrationOpensAt:
      wrongDate(v.registrationOpensAt) ||
      // Without a closing time teams register until the start.
      (!v.registrationClosesAt && opens && start && opens >= start ? 'hackathons.builder.errRegistrationOpens' : false),
    registrationClosesAt:
      wrongDate(v.registrationClosesAt) ||
      (closes && start && closes > start ? 'hackathons.builder.errRegistration' : false) ||
      (closes && opens && closes <= opens ? 'hackathons.builder.errRegistrationOrder' : false),
    startsAt: wrongDate(v.startsAt, true),
    endsAt: wrongDate(v.endsAt, true) || (start && end && end <= start ? 'hackathons.builder.errEnd' : false),
    submissionDeadline:
      wrongDate(v.submissionDeadline) ||
      (due && start && end && start < end && (due < start || due > end) ? 'hackathons.builder.errDeadline' : false),
    minTeamSize:
      wrongSize(v.minTeamSize) ||
      (!wrongSize(v.maxTeamSize) && v.minTeamSize > v.maxTeamSize && 'hackathons.builder.errTeamSize'),
    maxTeamSize: wrongSize(v.maxTeamSize),
    maxTeams:
      v.maxTeams !== null &&
      !(Number.isInteger(v.maxTeams) && v.maxTeams >= 1 && v.maxTeams <= TEAMS_MAX) &&
      'hackathons.builder.errMaxTeams',
  })
}

/** A cleared number field gives NaN: that is a mistake with words, not a broken form. */
const count = z.number().or(z.nan())

/** `saveHackathon`: HackathonFormValues as they are. Empty texts and times become null, times get `+05:00`. */
export const hackathonSchema = z
  .object({
    id: id.nullish().transform((v) => v ?? undefined),
    title: z.string(),
    summary: z.string(),
    description: z.string(),
    registrationOpensAt: z.string(),
    registrationClosesAt: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
    submissionDeadline: z.string(),
    minTeamSize: count,
    maxTeamSize: count,
    maxTeams: count.nullable(),
    partnerId: id.nullable(),
    visibility: z.enum(['school', 'public']),
    /** «Сразу открыть регистрацию», only for a new one */
    openRegistrationNow: z.boolean().default(false),
    /** An edit: the fields this person has changed. The form may be older than the row, and only these are written. */
    changed: z.array(z.string()).max(40).optional(),
  })
  .superRefine((v, ctx) => addErrors(ctx, checkHackathon(v)))
  .transform((v) => ({
    ...v,
    title: tidyLine(v.title),
    summary: tidyLine(v.summary) || null,
    description: tidyText(v.description) || null,
    registrationOpensAt: almatyIso(v.registrationOpensAt),
    registrationClosesAt: almatyIso(v.registrationClosesAt),
    startsAt: almatyIso(v.startsAt)!,
    endsAt: almatyIso(v.endsAt)!,
    submissionDeadline: almatyIso(v.submissionDeadline),
  }))
export type HackathonInput = z.input<typeof hackathonSchema>

/** `deleteHackathon` */
export const hackathonIdSchema = z.object({ id })

/** Never `finished`: that step gives out certificates (P7). */
export const hackathonStatusSchema = z.object({
  hackathonId: id,
  status: z.enum(['registration_open', 'in_progress', 'judging']) satisfies z.ZodType<OrganiserStatus>,
})

/** `registerTeam` and `unregisterTeam` */
export const registerSchema = z.object({ hackathonId: id, teamId: id })
/** `ensureMaterialsWork` */
export const materialsSchema = z.object({ hackathonId: id, teamId: id })
export const submitMaterialsSchema = z.object({
  hackathonId: id,
  teamId: id,
  workId: id,
  version: draftVersion,
  noSurnameConfirmed: z.boolean(),
})
