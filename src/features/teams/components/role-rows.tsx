'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef } from 'react'
import { Chip } from '@/components/ui/chip'
import { IconButton } from '@/components/ui/icon-button'
import { Stepper } from '@/components/ui/stepper'
import { TextField } from '@/components/ui/text-field'
import { CUSTOM_ROLE_MAX, ROLE_SLOTS_MAX } from '@/config/limits'
import { FieldGroup } from '@/features/volunteer/components/form-fields'
import type { FieldErrors } from '@/features/works/field-errors'
import { useMessage } from '@/i18n/use-message'
import { cn } from '@/lib/cn'
import { ROLE_PRESETS, roleLabel, type RolePreset } from '../roles'
import { TEAM_ROLES_MAX, type RoleInput } from '../schemas'

/**
 * The errors that still hold after `onChange`: an edited row starts clean, and a row that has moved up is another one than
 * the number in `roles.2.title` meant.
 */
export function roleErrorsAfter(errors: FieldErrors, before: readonly RoleInput[], after: readonly RoleInput[]) {
  return Object.fromEntries(
    Object.entries(errors).filter(([field]) => {
      const [list, row] = field.split('.')
      return list !== 'roles' || (row !== undefined && before[Number(row)] === after[Number(row)])
    }),
  ) as FieldErrors
}

type RoleRowsProps = {
  roles: readonly RoleInput[]
  onChange: (roles: RoleInput[]) => void
  /** As `checkTeamCall` gives them: `roles` stands under the chips, `roles.0.title` and `roles.0.line` in the row */
  errors?: FieldErrors
  /** Places already taken, by role id: such a role stays, and its number of places cannot go below them */
  locked?: Readonly<Record<string, number>>
  /** The sheet has no field above the chips: it opens on them, without the keyboard of a phone over the rows */
  startsHere?: boolean
}

/**
 * With text at 200 % a phone leaves the list 14rem or less. The buttons then keep the 44 px a finger needs and do not
 * grow with the text: the «+» of the stepper would lie outside the screen.
 */
const NARROW = [
  '@max-[14rem]:p-2.5 @max-[14rem]:hyphens-auto',
  '@max-[14rem]:[&_button]:size-[44px] @max-[14rem]:[&_button>span]:size-full',
  '@max-[14rem]:[&_input[type=number]]:w-[44px]',
]

/** Whom the team looks for: a chip adds a role, its row says how many people and what they will do (P4-S9). */
export function RoleRows({ roles, onChange, errors = {}, locked = {}, startsHere = false }: RoleRowsProps) {
  const t = useTranslations('teams')
  const message = useMessage()
  const id = useId()
  const full = roles.length >= TEAM_ROLES_MAX
  const taken = (role: RoleInput) => (role.id && locked[role.id]) || 0
  const rowOf = (preset: RolePreset) => roles.findIndex((role) => role.preset === preset)
  const fixed = (preset: RolePreset) => {
    const chosen = roles[rowOf(preset)]
    return chosen ? taken(chosen) > 0 : full
  }
  const firstFree = ROLE_PRESETS.find((preset) => !fixed(preset))
  const errorOf = (field: string) => {
    const error = errors[field]
    return error && message(error.key, error.values)
  }

  // Where the focus goes after the change: into the new row, or back to the chip whose row has gone
  const next = useRef<string | null>(null)
  useEffect(() => {
    if (next.current === null) return
    document.getElementById(next.current)?.focus()
    next.current = null
  }, [roles])

  const add = (preset: RolePreset | null) => {
    // A role of one's own starts with its name; for the others a keyboard on the screen would only be in the way
    next.current = `${id}-${preset ? 'row' : 'title'}-${roles.length}`
    onChange([...roles, { preset, title: '', slots: 1, line: '' }])
  }
  const remove = (index: number) => {
    next.current = `${id}-add-${roles[index]?.preset ?? 'custom'}`
    onChange(roles.filter((_, i) => i !== index))
  }
  const change = (index: number, over: Partial<RoleInput>) =>
    onChange(roles.map((role, i) => (i === index ? { ...role, ...over } : role)))

  const listError = errorOf('roles')
  return (
    <div className="@container flex flex-col gap-3">
      <FieldGroup
        legend={t('rolesTitle')}
        error={listError}
        hint={full ? t('sheet.rolesMax', { n: TEAM_ROLES_MAX }) : undefined}
      >
        <div className="flex flex-wrap gap-2 @max-[14rem]:hyphens-auto">
          {ROLE_PRESETS.map((preset) => {
            const index = rowOf(preset)
            const chosen = index >= 0
            return (
              <Chip
                key={preset}
                id={`${id}-add-${preset}`}
                label={roleLabel(preset, t)}
                selected={chosen}
                disabled={fixed(preset)}
                onClick={() => (chosen ? remove(index) : add(preset))}
                // The group cannot hold the focus itself, and neither can a chip that is fixed
                data-invalid={preset === firstFree && listError ? true : undefined}
                data-autofocus={preset === firstFree && startsHere ? true : undefined}
                data-testid={`teamcall-role-${preset}`}
              />
            )
          })}
          <Chip
            id={`${id}-add-custom`}
            glyph="plus"
            label={t('sheet.customRole')}
            disabled={full}
            onClick={() => add(null)}
            data-testid="teamcall-role-custom"
          />
        </div>
      </FieldGroup>
      {roles.length > 0 && (
        <ul className="flex flex-col gap-3">
          {roles.map((role, i) => {
            const named = role.preset ?? role.title.trim()
            const label = named ? roleLabel(named, t) : t('sheet.customRole')
            const filled = taken(role)
            return (
              <li
                key={role.id ?? role.preset ?? `custom-${i}`}
                data-testid="teamcall-row"
                data-id={role.preset ?? 'custom'}
              >
                <div
                  id={`${id}-row-${i}`}
                  role="group"
                  aria-label={label}
                  tabIndex={-1}
                  className={cn('flex flex-col gap-3 rounded-option bg-white p-4 inset-ring inset-ring-line', NARROW)}
                >
                  <div className="flex items-start gap-2 @max-[14rem]:flex-col-reverse @max-[14rem]:items-stretch @max-[14rem]:gap-0">
                    {role.preset ? (
                      <p className="min-w-0 flex-1 text-body-strong wrap-anywhere">{label}</p>
                    ) : (
                      <TextField
                        id={`${id}-title-${i}`}
                        label={t('sheet.customRole')}
                        autoComplete="off"
                        counter={CUSTOM_ROLE_MAX}
                        value={role.title}
                        error={errorOf(`roles.${i}.title`)}
                        onChange={(e) => change(i, { title: e.target.value })}
                        className="min-w-0 flex-1"
                        data-testid="teamcall-role-title"
                      />
                    )}
                    {filled === 0 && (
                      <IconButton
                        glyph="close"
                        size="sm"
                        label={t('sheet.removeRole', { role: label })}
                        onClick={() => remove(i)}
                        className="-mt-2.5 -mr-2.5 @max-[14rem]:m-0 @max-[14rem]:self-end"
                        data-testid="teamcall-role-remove"
                      />
                    )}
                  </div>
                  <Stepper
                    label={t('sheet.slots')}
                    min={Math.max(1, filled)}
                    max={ROLE_SLOTS_MAX}
                    value={role.slots}
                    onChange={(slots) => change(i, { slots })}
                    className="@max-[14rem]:*:first:basis-full"
                    data-testid="teamcall-role-slots"
                  />
                  {filled > 0 && <p className="text-small text-muted">{t('sheet.taken', { n: filled })}</p>}
                  <TextField
                    label={t('sheet.roleLine')}
                    autoComplete="off"
                    value={role.line}
                    error={errorOf(`roles.${i}.line`)}
                    onChange={(e) => change(i, { line: e.target.value })}
                    data-testid="teamcall-role-line"
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
