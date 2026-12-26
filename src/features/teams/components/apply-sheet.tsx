'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { TextArea } from '@/components/ui/text-area'
import { APPLICATION_MESSAGE_MAX } from '@/config/limits'
import { fieldErrors, type FieldErrors } from '@/features/works/field-errors'
import { useMessage } from '@/i18n/use-message'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { applyToTeam } from '../actions'
import { roleLabel } from '../roles'
import { applySchema } from '../schemas'
import type { TeamRole } from '../types'
import { ChoiceGroup } from './choice-group'

type ApplySheetProps = SheetState & {
  teamId: string
  /** All of the team; only those with a free place can be chosen */
  roles: readonly TeamRole[]
}

/**
 * «Заявка в команду» (P4-S10): one of the open roles and, if the student wants, a few words. Rendered while it is open.
 * The team may change under it: a role that was filled meanwhile leaves the list, what was typed stays.
 */
export function ApplySheet({ teamId, roles, ...sheet }: ApplySheetProps) {
  const t = useTranslations('teams')
  const message = useMessage()
  const [pending, act] = useAct()
  const free = roles.filter((role) => role.open)
  const [chosen, setChosen] = useState(free.length === 1 ? free[0]!.id : null)
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<FieldErrors<'teamRoleId' | 'message'>>({})
  const teamRoleId = free.some((role) => role.id === chosen) ? chosen : null
  const errorOf = (field: 'teamRoleId' | 'message') => {
    const error = errors[field]
    return error && message(error.key, error.values)
  }

  const submit = () => {
    const application = { teamId, teamRoleId, message: text }
    const checked = applySchema.safeParse(application)
    const wrong: typeof errors = {
      ...(free.length > 0 && !teamRoleId && { teamRoleId: { key: 'teams.errRole' } }),
      ...(!checked.success && fieldErrors(checked.error)),
    }
    setErrors(wrong)
    if (Object.keys(wrong).length > 0) return
    return act(() => applyToTeam(application), {
      onOk: sheet.onClose,
      onError: ({ key, values, field }) => {
        // The rest, e.g. a team that has just closed its call, is said above the button
        if (field !== 'message') return false
        setErrors({ message: { key, values } })
        return true
      },
    })
  }

  return (
    <FormSheet
      {...sheet}
      art="puzzle"
      title={t('applyTitle')}
      description={roles.length === 0 ? t('noRoles') : undefined}
      submitLabel={t('send')}
      submitTestId="apply-submit"
      pending={pending}
      onSubmit={submit}
      data-testid="apply-sheet"
    >
      {free.length > 0 && (
        <ChoiceGroup
          name="team-role"
          legend={t('pickRole')}
          options={free.map(({ id, title, line }) => ({ id, label: roleLabel(title, t), description: line }))}
          value={teamRoleId}
          onChange={(id) => {
            setChosen(id)
            setErrors({ ...errors, teamRoleId: undefined })
          }}
          error={errorOf('teamRoleId')}
          testId="apply-role"
        />
      )}
      <TextArea
        label={t('message')}
        counter={APPLICATION_MESSAGE_MAX}
        error={errorOf('message')}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setErrors({ ...errors, message: undefined })
        }}
        data-testid="apply-message"
      />
    </FormSheet>
  )
}
