'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { DateTimeField } from '@/components/ui/date-time-field'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { OptionRow } from '@/components/ui/option-row'
import { SelectField } from '@/components/ui/select-field'
import { TextField } from '@/components/ui/text-field'
import type { ArtName } from '@/config/art'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { grantCoordinator, revokeCoordinator } from '../actions'
import { grantScopes, type GrantScope } from '../schemas'
import type { GrantOptions, GrantRow } from '../types'
import { ActionButton } from './action-button'

type GrantItemProps = { grant: GrantRow; hideStudent?: boolean; onDone?: () => void }

/** One live status: who, where, until when, given by whom. */
export function GrantItem({ grant, hideStudent, onDone }: GrantItemProps) {
  const t = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const where = [t(`scope.${grant.scope}`), grant.target].filter(Boolean).join(' · ')
  const facts = [
    !hideStudent && where,
    grant.until && t('untilDate', { date: grant.until }),
    grant.grantedBy && t('grantedBy', { name: grant.grantedBy }),
  ]
  return (
    <ListRow
      as="li"
      data-id={grant.id}
      data-testid="grant-row"
      label={hideStudent ? where : grant.student}
      sublabel={facts.filter(Boolean).join(' · ')}
      trailing="button"
      trailingContent={
        <ActionButton
          label={t('revoke')}
          action={revokeCoordinator.bind(null, { grantId: grant.id })}
          done={tUi('done')}
          confirm={{ art: 'pegboard', title: t('revokeGrantTitle'), body: t('revokeGrantBody') }}
          onDone={onDone}
          data-testid="grant-revoke"
        />
      }
    />
  )
}

/** «Выдать статус» with its sheet [ROLE5]. */
export function GrantButton({ options, schoolId }: { options: GrantOptions; schoolId?: string }) {
  const t = useTranslations('teacher.school')
  const { value, show, sheet } = useSheet<true>()
  return (
    <>
      <Button size="md" onClick={() => show(true)} data-testid="grant-open">
        {t('grant')}
      </Button>
      {value && <GrantSheet options={options} schoolId={schoolId} sheet={sheet} />}
    </>
  )
}

const ART: Record<GrantScope, ArtName> = { school: 'gradcap', initiative: 'megaphone', campaign: 'mug' }
type Errors = { student?: string; target?: string; until?: string; time?: string }

function GrantSheet({ options, schoolId, sheet }: { options: GrantOptions; schoolId?: string; sheet: SheetState }) {
  const t = useTranslations('teacher.school')
  const tCommon = useTranslations('common')
  const [student, setStudent] = useState<string>()
  const [scope, setScope] = useState<GrantScope>('school')
  const [target, setTarget] = useState<string>()
  const [until, setUntil] = useState(options.schoolUntil)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [pending, act] = useAct()
  const targets = { school: [], initiative: options.initiatives, campaign: options.campaigns }[scope]
  const [date = '', time = ''] = until.split('T')

  const edited = (...fields: (keyof Errors)[]) =>
    setErrors({ ...errors, ...Object.fromEntries(fields.map((field) => [field, undefined])) })
  const changeUntil = (next: string) => {
    setUntil(next)
    edited('until', 'time')
  }
  const chooseScope = (next: GrantScope) => {
    setScope(next)
    setTarget(undefined)
    setErrors({})
    setUntil(next === 'school' ? options.schoolUntil : '')
  }
  const submit = () => {
    const missing: Errors = {
      student: student ? undefined : t('chooseMissing'),
      target: scope === 'school' || target ? undefined : t('chooseMissing'),
      until: date ? undefined : t('untilInvalid'),
      time: time ? undefined : t('timeMissing'),
    }
    setErrors(missing)
    if (Object.values(missing).some(Boolean)) return
    const where = scope === 'school' ? { scope, schoolId } : { scope, targetId: target }
    return act(() => grantCoordinator({ userId: student, until, note, ...where }), {
      done: t('granted'),
      onOk: sheet.onClose,
      onError: (error, text) => {
        if (error.field !== 'until') return false
        setErrors({ until: text })
        return true
      },
    })
  }

  return (
    <FormSheet
      {...sheet}
      size="tall"
      title={t('grantTitle')}
      submitLabel={t('grant')}
      submitTestId="grant-save"
      pending={pending}
      onSubmit={submit}
      data-testid="grant-sheet"
    >
      <SelectField
        label={t('student')}
        placeholder={t('choose')}
        options={options.students.map((s) => ({
          value: s.id,
          label: s.name,
          description: s.grade ? tCommon('gradeLabel', { grade: s.grade }) : undefined,
        }))}
        value={student}
        onChange={(id) => {
          setStudent(id)
          edited('student')
        }}
        error={errors.student}
        hint={options.students.length === 0 ? t('noStudents') : undefined}
        disabled={options.students.length === 0}
        data-testid="grant-student"
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-small text-muted">{t('scopeTitle')}</legend>
        {grantScopes.map((s) => (
          <OptionRow
            key={s}
            type="radio"
            name="grant-scope"
            art={ART[s]}
            label={t(`scope.${s}`)}
            checked={scope === s}
            onChange={() => chooseScope(s)}
            data-testid={`grant-scope-${s}`}
          />
        ))}
        <p className="text-small text-muted">{t('scopeHelp')}</p>
      </fieldset>
      {scope !== 'school' && (
        <SelectField
          label={t(`scope.${scope}`)}
          placeholder={t('choose')}
          options={targets.map((x) => ({ value: x.id, label: x.title }))}
          value={target}
          onChange={(id) => {
            setTarget(id)
            setUntil(targets.find((x) => x.id === id)?.until ?? '')
            edited('target', 'until', 'time')
          }}
          error={errors.target}
          hint={targets.length === 0 ? t('noTargets') : undefined}
          disabled={targets.length === 0}
          data-testid="grant-target"
        />
      )}
      <DateTimeField
        legend={t('until')}
        start={{
          type: 'date',
          label: t('until'),
          value: date,
          error: errors.until,
          onChange: (e) => changeUntil(`${e.target.value}T${time}`),
        }}
        end={{
          type: 'time',
          label: t('time'),
          value: time,
          error: errors.time,
          onChange: (e) => changeUntil(`${date}T${e.target.value}`),
        }}
        data-testid="grant-until"
      />
      <TextField
        label={t('note')}
        optional
        maxLength={200}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        data-testid="grant-note"
      />
    </FormSheet>
  )
}
