// Input of the actions on teams (P4 §5.5) and the check of «Набор в команду», the same in the browser and on the server.
// Who may do it is decided by the RPCs and by RLS.
import { z } from 'zod'
import { CUSTOM_ROLE_MAX, ROLE_SLOTS_MAX } from '@/config/limits'
import { addErrors, errorsOf, type FieldErrors } from '@/features/works/field-errors'
import { fits, tidyLine, tidyText } from '@/features/works/text'
import { applicationMessageSchema } from './message'
import { ROLE_PRESETS, rolePreset, type RolePreset } from './roles'

export const TEAM_NAME = { min: 2, max: 80 } as const
export const TEAM_ABOUT_MAX = 2000
export const TEAM_ROLES_MAX = 6
export const ROLE_LINE_MAX = 120

const id = z.uuid()
const optionalId = id.nullish().transform((v) => v ?? undefined)

/** One row of the sheet. `title` counts for a role of one's own only (`preset: null`); `id`: the role is there already. */
export type RoleInput = { id?: string; preset: RolePreset | null; title: string; slots: number; line: string }

const roleRow = z.object({
  id: id.optional(),
  preset: z.enum(ROLE_PRESETS).nullish(),
  title: z.string().optional(),
  slots: z.number().int().min(1).max(ROLE_SLOTS_MAX),
  line: z.string().nullish(),
})
type RoleRow = z.input<typeof roleRow>

/** What `team_roles.title` keeps: the key of a preset, also when somebody types its word, or a text of one's own */
const titleOf = ({ preset, title = '' }: RoleRow) => preset ?? rolePreset(title) ?? tidyLine(title)
const storedRole = (role: z.output<typeof roleRow>) => ({
  ...(role.id && { id: role.id }),
  title: titleOf(role),
  slots: role.slots,
  line: tidyLine(role.line ?? '') || null,
})

const checkRoles = (roles: readonly RoleRow[]): FieldErrors =>
  errorsOf({
    roles: roles.length > TEAM_ROLES_MAX && {
      key: 'teams.sheet.rolesMax',
      values: { n: String(TEAM_ROLES_MAX) },
    },
    ...Object.fromEntries(
      roles.flatMap((role, i) => [
        [`roles.${i}.title`, !fits(titleOf(role), 2, CUSTOM_ROLE_MAX) && 'teams.sheet.errRole'],
        [`roles.${i}.line`, tidyLine(role.line ?? '').length > ROLE_LINE_MAX && 'teams.sheet.errLine'],
      ]),
    ),
  })

/** By field: `name`, `about`, `roles`, `roles.0.title`, `roles.0.line` */
export const checkTeamCall = (values: {
  name: string
  about?: string | null
  roles: readonly RoleRow[]
}): FieldErrors => ({
  ...errorsOf({
    name: !fits(tidyLine(values.name), TEAM_NAME.min, TEAM_NAME.max) && 'teams.sheet.errName',
    about: tidyText(values.about ?? '').length > TEAM_ABOUT_MAX && 'teams.sheet.errAbout',
    roles: values.roles.length === 0 && 'teams.sheet.needRole',
  }),
  ...checkRoles(values.roles),
})

export const teamCallSchema = z
  .object({
    name: z.string(),
    about: z.string().nullish(),
    roles: z.array(roleRow),
    workId: optionalId,
    context: z.enum(['work', 'hackathon']),
  })
  .superRefine((v, ctx) => addErrors(ctx, checkTeamCall(v)))
  .transform((v) => ({
    ...v,
    name: tidyLine(v.name),
    about: tidyText(v.about ?? '') || null,
    roles: v.roles.map(storedRole),
  }))

/** All rows of the team at once. An empty list is allowed: such a team takes anybody. */
export const teamRolesSchema = z
  .object({ teamId: id, roles: z.array(roleRow), removeIds: z.array(id).max(50).default([]) })
  .superRefine((v, ctx) => addErrors(ctx, checkRoles(v.roles)))
  .transform((v) => ({ ...v, roles: v.roles.map(storedRole) }))

export const teamIdSchema = z.object({ teamId: id })
export const recruitingSchema = z.object({ teamId: id, isRecruiting: z.boolean() })
export const memberSchema = z.object({ teamId: id, userId: id })
export const transferSchema = z.object({ teamId: id, newOwnerId: id })

/** `teamRoleId` empty: any role */
export const applySchema = z.object({
  teamId: id,
  teamRoleId: optionalId,
  message: z
    .string()
    .nullish()
    .transform((v) => v ?? '')
    .pipe(applicationMessageSchema),
})
export const applicationIdSchema = z.object({ applicationId: id })
export const decideSchema = z.object({ applicationId: id, accept: z.boolean() })
