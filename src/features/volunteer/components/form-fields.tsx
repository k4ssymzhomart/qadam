'use client'
// Parts of `InitiativeForm` that the kit does not have as one field.
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Checkbox, type CheckboxProps } from '@/components/ui/checkbox'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { Glyph } from '@/components/ui/glyph'
import { IconButton } from '@/components/ui/icon-button'
import { ListRow } from '@/components/ui/list-row'
import { SelectField } from '@/components/ui/select-field'
import { Stepper } from '@/components/ui/stepper'
import { Toggle } from '@/components/ui/toggle'
import { categories, type Category } from '@/config/categories'
import { GRADES, MAX_COORDINATORS } from '../form-values'
import type { PersonOption } from '../types'

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-small text-danger-ink">
      <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
      <span>{children}</span>
    </p>
  )
}

type GroupProps = {
  legend: string
  error?: string
  hint?: string
  /** One choice out of several */
  radio?: boolean
  children: ReactNode
  'data-testid'?: string
}

/** Several controls under one label, which looks like the label of a `TextField`. */
export function FieldGroup({ legend, error, hint, radio, children, ...rest }: GroupProps) {
  const id = useId()
  const note = error ?? hint
  return (
    <fieldset
      role={radio ? 'radiogroup' : undefined}
      aria-describedby={note ? id : undefined}
      className="min-w-0"
      {...rest}
    >
      <legend className="mb-2 text-small text-muted">{legend}</legend>
      {children}
      {error ? (
        <FieldError id={id}>{error}</FieldError>
      ) : (
        hint && (
          <p id={id} className="mt-1.5 text-small text-muted">
            {hint}
          </p>
        )
      )}
    </fieldset>
  )
}

/** The twelve categories; their art is the only picture an action has (docs/02 §7.19). */
export function CategoryField({
  id,
  value,
  onChange,
  error,
}: {
  id: string
  value: Category | null
  onChange: (category: Category) => void
  error?: string
}) {
  const t = useTranslations('volunteer.form')
  const tCategories = useTranslations('categories')
  return (
    <FieldGroup radio legend={t('category')} error={error} data-testid={id}>
      {/* `rem` grows with the reader's text size: one column at 200 % */}
      <div className="@container">
        <div className="grid grid-cols-2 gap-2 @max-[15rem]:grid-cols-1">
          {categories.map(({ key, art }, i) => (
            <ChoiceTile
              key={key}
              variant="row"
              art={art}
              label={tCategories(key)}
              name={id}
              value={key}
              selected={key === value}
              onChange={() => onChange(key)}
              // The list of wrong fields leads here, and a group cannot hold the focus itself
              {...(i === 0 && { id, 'data-invalid': error ? true : undefined })}
            />
          ))}
        </div>
      </div>
    </FieldGroup>
  )
}

/** A checkbox that has to be ticked, with its message. */
export function RequiredCheck({ error, ...rest }: CheckboxProps & { error?: string }) {
  const id = useId()
  return (
    <div>
      <Checkbox {...rest} aria-invalid={error ? true : undefined} aria-describedby={error ? id : undefined} />
      {error && <FieldError id={id}>{error}</FieldError>}
    </div>
  )
}

export function ToggleRow({
  label,
  checked,
  onChange,
  testId,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  testId: string
}) {
  return (
    // The wrapper makes it the last row of its group, without a divider
    <div>
      <ListRow
        label={label}
        trailing="toggle"
        trailingContent={<Toggle checked={checked} onCheckedChange={onChange} data-testid={testId} />}
      />
    </div>
  )
}

/** «Мест» with «Без ограничения». The number stays in mind while the limit is off. */
export function CapacityField({
  id,
  value,
  onChange,
  error,
}: {
  id: string
  value: number | null
  onChange: (capacity: number | null) => void
  /** Also for fewer places than have signed up: the stepper would put the number right without a word */
  error?: string
}) {
  const t = useTranslations('volunteer.form')
  const errorId = useId()
  const last = useRef(value ?? 30)
  useEffect(() => {
    if (value !== null) last.current = value
  }, [value])
  return (
    <div role="group" aria-label={t('capacity')} className="flex flex-col">
      {value === null ? (
        // As tall as the stepper, so nothing below moves
        <p className="flex min-h-14 items-center text-body text-muted">{t('capacity')}</p>
      ) : (
        <Stepper
          id={id}
          label={t('capacity')}
          value={value}
          onChange={onChange}
          min={1}
          max={5000}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          data-testid={id}
        />
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
      <Checkbox
        label={t('noLimit')}
        checked={value === null}
        onChange={(e) => onChange(e.target.checked ? null : last.current)}
        data-testid={`${id}-none`}
      />
    </div>
  )
}

type GradesProps = {
  /** `${id}-gradeMin` and `${id}-gradeMax` */
  id: string
  min: number | null
  max: number | null
  onChange: (field: 'gradeMin' | 'gradeMax', grade: number | null) => void
  error?: string
}
/** «Кто может записаться»: from one grade to another; an open end means no limit there. */
export function GradesField({ id, min, max, onChange, error }: GradesProps) {
  const t = useTranslations('volunteer.form')
  const tCommon = useTranslations('common')
  const options = [
    { value: '', label: t('gradeAny') },
    ...GRADES.map((grade) => ({ value: String(grade), label: tCommon('gradeLabel', { grade }) })),
  ]
  const select = (field: 'gradeMin' | 'gradeMax', value: number | null) => (
    <SelectField
      id={`${id}-${field}`}
      label={t(field === 'gradeMin' ? 'gradeFrom' : 'gradeTo')}
      options={options}
      value={value === null ? '' : String(value)}
      onChange={(next) => onChange(field, next === '' ? null : Number(next))}
      error={field === 'gradeMax' ? error : undefined}
      data-testid={`${id}-${field}`}
    />
  )
  return (
    <FieldGroup legend={t('grades')}>
      <div className="@container">
        <div className="grid grid-cols-2 items-start gap-3 @max-[15rem]:grid-cols-1">
          {select('gradeMin', min)}
          {select('gradeMax', max)}
        </div>
      </div>
    </FieldGroup>
  )
}

type CoordinatorsProps = {
  id: string
  value: readonly string[]
  students: readonly PersonOption[]
  onChange: (ids: string[]) => void
  error?: string
}
/** Up to three students who may mark the participants of this action. */
export function CoordinatorsField({ id, value, students, onChange, error }: CoordinatorsProps) {
  const t = useTranslations('teacher.initiatives.form')
  const root = useRef<HTMLDivElement>(null)
  const removed = useRef(false)
  useEffect(() => {
    if (!removed.current) return
    removed.current = false
    root.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`)?.focus() // the pressed button has gone with its row
  }, [value, id])
  const chosen = value.flatMap((one) => students.find((s) => s.id === one) ?? [])
  const full = chosen.length >= MAX_COORDINATORS
  return (
    <div ref={root} className="flex flex-col gap-1">
      <SelectField
        id={id}
        label={t('coordinators')}
        optional
        placeholder={t('addCoordinator')}
        options={students
          .filter((s) => !value.includes(s.id))
          .map((s) => ({ value: s.id, label: s.name, description: s.meta ?? undefined }))}
        onChange={(student) => onChange([...value, student])}
        hint={t('coordinatorsHint')}
        error={error}
        disabled={full || students.length === 0}
        data-testid={id}
      />
      {chosen.length > 0 && (
        <ul aria-label={t('coordinators')}>
          {chosen.map((student) => (
            <ListRow
              key={student.id}
              as="li"
              data-id={student.id}
              data-testid={`${id}-chosen`}
              label={student.name}
              sublabel={student.meta}
              trailing="button"
              trailingContent={
                <IconButton
                  glyph="close"
                  label={t('removeCoordinator', { name: student.name })}
                  onClick={() => {
                    removed.current = true
                    onChange(value.filter((one) => one !== student.id))
                  }}
                />
              }
            />
          ))}
        </ul>
      )}
    </div>
  )
}
