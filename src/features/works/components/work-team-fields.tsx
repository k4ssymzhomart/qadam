'use client'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import { Toggle } from '@/components/ui/toggle'
import { roleErrorsAfter, RoleRows } from '@/features/teams/components/role-rows'
import { TEAM_NAME, type RoleInput } from '@/features/teams/schemas'
import { useMessage } from '@/i18n/use-message'
import type { FieldErrors } from '../field-errors'
import type { WorkForm } from '../types'

export type TeamDraft = { on: boolean; name: string; about: string; roles: RoleInput[] }

type WorkTeamFieldsProps = {
  /** The team that the work has already */
  team: WorkForm['team']
  /** People join knowing whose work it is, so an anonymous one cannot look for them */
  anonymous: boolean
  /** The way to the signature, beside the reason why there is no team */
  toSignature: ReactNode
  value: TeamDraft
  onChange: (value: Partial<TeamDraft>) => void
  errors: FieldErrors
  onErrors: (errors: FieldErrors) => void
}

/** «Нужна команда?» in the builder (P4-S9): the same questions as in `TeamCallSheet`, behind a switch. */
export function WorkTeamFields({
  team,
  anonymous,
  toSignature,
  value,
  onChange,
  errors,
  onErrors,
}: WorkTeamFieldsProps) {
  const t = useTranslations('projects.builder')
  const tTeams = useTranslations('teams')
  const message = useMessage()
  if (team) {
    return (
      <Notice tone="success" data-testid="builder-team-ready">
        <span className="wrap-anywhere">{t('teamReady', { name: team.name })}</span>
      </Notice>
    )
  }

  const errorOf = (field: 'name' | 'about') => {
    const error = errors[field]
    return error && message(error.key, error.values)
  }
  const edit = (field: 'name' | 'about', text: string) => {
    onErrors({ ...errors, [field]: undefined })
    onChange({ [field]: text })
  }
  return (
    <>
      <div>
        <ListRow
          label={tTeams('open')}
          sublabel={t('teamHint')}
          trailing="toggle"
          trailingContent={
            <Toggle
              checked={value.on && !anonymous}
              disabled={anonymous}
              onCheckedChange={(on) => onChange({ on })}
              data-testid="builder-team-toggle"
            />
          }
        />
      </div>
      {anonymous && (
        <Notice tone="info" action={toSignature} data-testid="builder-team-anonymous">
          {t('anonymousNoTeam')}
        </Notice>
      )}
      {value.on && !anonymous && (
        <>
          <TextField
            label={tTeams('sheet.name')}
            autoComplete="off"
            counter={TEAM_NAME.max}
            value={value.name}
            error={errorOf('name')}
            onChange={(event) => edit('name', event.target.value)}
            data-testid="teamcall-name"
          />
          <TextArea
            label={tTeams('sheet.about')}
            value={value.about}
            error={errorOf('about')}
            onChange={(event) => edit('about', event.target.value)}
            data-testid="teamcall-about"
          />
          <RoleRows
            roles={value.roles}
            errors={errors}
            onChange={(roles) => {
              onErrors(roleErrorsAfter(errors, value.roles, roles))
              onChange({ roles })
            }}
          />
        </>
      )}
    </>
  )
}
