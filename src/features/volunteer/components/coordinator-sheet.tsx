'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { DateTimeField } from '@/components/ui/date-time-field'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { SelectField } from '@/components/ui/select-field'
import { ActionButton } from '@/features/admin/components/action-button'
import { defaultGrantExpiry } from '@/features/admin/grant-expiry'
import type { CoordinatorGrant } from '@/features/attendance/types'
import { ALMATY_OFFSET_MIN } from '@/lib/almaty'
import { useAct } from '@/lib/use-act'
import { grantInitiativeCoordinator, revokeCoordinatorGrant } from '../actions'
import type { PersonOption } from '../types'

type CoordinatorSheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  initiativeId: string
  /** End of the action (ISO): «До» starts at the end of the next day */
  endsAt: string
  /** That default end as text from the server, for the sentence under «До» */
  untilLabel?: string | null
  /** Who has the status now */
  grants: readonly CoordinatorGrant[]
  /** Verified students of the school */
  students: readonly PersonOption[]
}

/** As the value of the two fields: '2026-12-20T23:59' in Almaty */
const suggestedUntil = (endsAt: string) => {
  const until = defaultGrantExpiry({ scope: 'initiative', endsAt })
  return until ? new Date(until.getTime() + ALMATY_OFFSET_MIN * 60_000).toISOString().slice(0, 16) : ''
}

/** «Назначить координатора» for the curator of one action (P3-S16): who has the status, and one more student. */
export function CoordinatorSheet({ onAfterClose, ...props }: CoordinatorSheetProps) {
  const [round, setRound] = useState(0) // every opening starts with an empty form
  const act = useAct()
  return (
    <CoordinatorForm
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

type Errors = { student?: string; date?: string; time?: string }

function CoordinatorForm({
  open,
  onClose,
  onAfterClose,
  initiativeId,
  endsAt,
  untilLabel,
  grants,
  students,
  act: [pending, act],
}: CoordinatorSheetProps & { act: ReturnType<typeof useAct> }) {
  const t = useTranslations('teacher.initiatives')
  const tSchool = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const [suggested] = useState(() => suggestedUntil(endsAt))
  const [student, setStudent] = useState<string>()
  const [until, setUntil] = useState(suggested)
  const [errors, setErrors] = useState<Errors>({})
  const [date = '', time = ''] = until.split('T')
  const others = students.filter((s) => !grants.some((g) => g.userId === s.id))

  const changeUntil = (next: string) => {
    setUntil(next)
    setErrors({ ...errors, date: undefined, time: undefined })
  }
  const submit = () => {
    const missing: Errors = {
      student: others.some((s) => s.id === student) ? undefined : tSchool('chooseMissing'),
      date: date ? undefined : tSchool('untilInvalid'),
      time: time ? undefined : tSchool('timeMissing'),
    }
    setErrors(missing)
    if (Object.values(missing).some(Boolean)) return
    return act(() => grantInitiativeCoordinator({ initiativeId, userId: student, expiresAt: until }), {
      done: tSchool('granted'),
      onOk: onClose,
      onError: ({ field }, text) => {
        if (field !== 'expiresAt') return false
        setErrors({ date: text })
        return true
      },
    })
  }

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      size="tall"
      title={t('grantCoordinator')}
      submitLabel={tSchool('grant')}
      submitTestId="coordinator-sheet-save"
      pending={pending}
      onSubmit={submit}
      data-testid="coordinator-sheet"
    >
      {grants.length > 0 && (
        <ul aria-label={tSchool('coordinators')}>
          {grants.map((grant) => (
            <ListRow
              key={grant.id}
              as="li"
              data-id={grant.id}
              data-testid="coordinator-row"
              label={grant.name}
              sublabel={grant.untilLabel && tSchool('untilDate', { date: grant.untilLabel })}
              trailing="button"
              trailingContent={
                <ActionButton
                  label={t('revoke')}
                  action={revokeCoordinatorGrant.bind(null, { grantId: grant.id })}
                  done={tUi('done')}
                  confirm={{
                    art: 'pegboard',
                    title: tSchool('revokeGrantTitle'),
                    body: tSchool('revokeGrantBody'),
                  }}
                  data-testid="coordinator-revoke"
                />
              }
            />
          ))}
        </ul>
      )}
      <SelectField
        label={tSchool('student')}
        placeholder={tSchool('choose')}
        options={others.map((s) => ({ value: s.id, label: s.name, description: s.meta ?? undefined }))}
        value={student}
        onChange={(id) => {
          setStudent(id)
          setErrors({ ...errors, student: undefined })
        }}
        error={errors.student}
        hint={others.length === 0 ? tSchool('noTargets') : undefined}
        disabled={others.length === 0}
        data-testid="coordinator-student"
      />
      <DateTimeField
        legend={tSchool('until')}
        start={{
          type: 'date',
          label: tSchool('until'),
          value: date,
          error: errors.date,
          onChange: (e) => changeUntil(`${e.target.value}T${time}`),
        }}
        end={{
          type: 'time',
          label: tSchool('time'),
          value: time,
          error: errors.time,
          onChange: (e) => changeUntil(`${date}T${e.target.value}`),
        }}
        data-testid="coordinator-until"
      />
      {untilLabel && suggested && until === suggested && (
        <p className="text-small text-muted">{t('coordinatorBody', { date: untilLabel })}</p>
      )}
    </FormSheet>
  )
}
