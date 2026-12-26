'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { fieldErrors, type FieldErrors } from '@/features/works/field-errors'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { updateTeamRoles } from '../actions'
import { rolePreset } from '../roles'
import { teamRolesSchema, type RoleInput } from '../schemas'
import type { TeamRole } from '../types'
import { roleErrorsAfter, RoleRows } from './role-rows'

const toRow = ({ id, title, slots, line }: TeamRole): RoleInput => {
  const preset = rolePreset(title)
  return { id, preset, title: preset ? '' : title, slots, line: line ?? '' }
}

type RolesEditorSheetProps = SheetState & { teamId: string; roles: readonly TeamRole[] }

/** «Изменить роли» (P4 §6): the rows of the call sheet. Places that are taken stay, also those taken while it is open. */
export function RolesEditorSheet({ teamId, roles: now, ...sheet }: RolesEditorSheetProps) {
  const t = useTranslations('teams')
  const tProjects = useTranslations('projects')
  const tUi = useTranslations('ui')
  const [pending, act] = useAct()
  const [before] = useState(now)
  const [roles, setRoles] = useState(() => now.map(toRow))
  const [errors, setErrors] = useState<FieldErrors>({})

  const submit = () => {
    const kept = new Set(roles.map((role) => role.id))
    const change = { teamId, roles, removeIds: before.map((role) => role.id).filter((id) => !kept.has(id)) }
    const checked = teamRolesSchema.safeParse(change)
    setErrors(checked.success ? {} : fieldErrors(checked.error))
    if (!checked.success) return
    return act(() => updateTeamRoles(change), {
      done: tUi('saved'),
      onOk: sheet.onClose,
      onError: ({ key, values, field = '' }) => {
        if (!/^roles\b/.test(field)) return false
        setErrors({ [field]: { key, values } })
        return true
      },
    })
  }

  return (
    <FormSheet
      {...sheet}
      size="tall"
      title={t('editRoles')}
      submitLabel={tProjects('save')}
      submitTestId="team-roles-save"
      pending={pending}
      onSubmit={submit}
      data-testid="team-roles-sheet"
    >
      <RoleRows
        roles={roles}
        errors={errors}
        locked={Object.fromEntries(now.map((role) => [role.id, role.filled]))}
        startsHere
        onChange={(next) => {
          setErrors(roleErrorsAfter(errors, roles, next))
          setRoles(next)
        }}
      />
    </FormSheet>
  )
}
