'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { SelectField } from '@/components/ui/select-field'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import type { FieldErrors } from '@/features/works/field-errors'
import { useMessage } from '@/i18n/use-message'
import { useAct } from '@/lib/use-act'
import { createTeamCall } from '../actions'
import { checkTeamCall, TEAM_NAME, type RoleInput } from '../schemas'
import { roleErrorsAfter, RoleRows } from './role-rows'

type TeamCallSheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  /** Where it was opened: the analytics event wants to know */
  context: 'work' | 'hackathon'
  /** What stands in the fields at first, e.g. «Команда · {hackathon}» */
  name?: string
  about?: string
  /** The work that looks for people; it then belongs to the new team */
  workId?: string
  /** My works that could look for people, to choose one here; without effect beside `workId` */
  works?: readonly { id: string; title: string }[]
}

/** «Набор в команду» (P4-S9): name, a few words, roles. The action leads to the page of the new team. */
export function TeamCallSheet({ onAfterClose, ...props }: TeamCallSheetProps) {
  const [round, setRound] = useState(0) // every opening starts with what the page gives
  const act = useAct()
  return (
    <TeamCallForm
      key={round}
      {...props}
      act={act}
      onAfterClose={() => {
        setRound((n) => n + 1)
        onAfterClose?.()
      }}
    />
  )
}

function TeamCallForm({
  open,
  onClose,
  onAfterClose,
  context,
  workId,
  works = [],
  act: [pending, act],
  ...start
}: TeamCallSheetProps & { act: ReturnType<typeof useAct> }) {
  const t = useTranslations('teams')
  const message = useMessage()
  // The title of a hackathon may be longer than the name of a team
  const [name, setName] = useState(() => (start.name ?? '').slice(0, TEAM_NAME.max).trim())
  const [about, setAbout] = useState(start.about ?? '')
  const [work, setWork] = useState('')
  const [roles, setRoles] = useState<RoleInput[]>([])
  const [errors, setErrors] = useState<FieldErrors>({})
  const choosesWork = !workId && works.length > 0

  const errorOf = (field: string) => {
    const error = errors[field]
    return error && message(error.key, error.values)
  }
  const clear = (field: string) => setErrors((all) => ({ ...all, [field]: undefined }))

  const submit = () => {
    const wrong = checkTeamCall({ name, about, roles })
    setErrors(wrong)
    if (Object.keys(wrong).length > 0) return
    return act(() => createTeamCall({ name, about, roles, workId: workId ?? (work || null), context }), {
      onError: ({ key, values, field = '' }) => {
        // What has no field here is said above the button
        const shown = ['name', 'about', ...(choosesWork ? ['workId'] : [])].includes(field) || /^roles\b/.test(field)
        if (shown) setErrors({ [field]: { key, values } })
        return shown
      },
    })
  }

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      size="tall"
      title={t('sheet.title')}
      submitLabel={t('openSubmit')}
      submitTestId="teamcall-submit"
      pending={pending}
      onSubmit={submit}
      data-testid="teamcall-sheet"
    >
      <TextField
        label={t('sheet.name')}
        autoComplete="off"
        counter={TEAM_NAME.max}
        value={name}
        error={errorOf('name')}
        onChange={(e) => {
          setName(e.target.value)
          clear('name')
        }}
        data-testid="teamcall-name"
      />
      <TextArea
        label={t('sheet.about')}
        value={about}
        error={errorOf('about')}
        onChange={(e) => {
          setAbout(e.target.value)
          clear('about')
        }}
        data-testid="teamcall-about"
      />
      {choosesWork && (
        <SelectField
          label={t('sheet.work')}
          options={[
            { value: '', label: t('sheet.noWork') },
            ...works.map(({ id, title }) => ({ value: id, label: title })),
          ]}
          value={work}
          error={errorOf('workId')}
          onChange={(next) => {
            setWork(next)
            clear('workId')
          }}
          data-testid="teamcall-work"
        />
      )}
      <RoleRows
        roles={roles}
        errors={errors}
        onChange={(next) => {
          setErrors(roleErrorsAfter(errors, roles, next))
          setRoles(next)
        }}
      />
    </FormSheet>
  )
}
