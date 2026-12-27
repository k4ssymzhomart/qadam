'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { DateTimeField } from '@/components/ui/date-time-field'
import { ErrorSummary } from '@/components/ui/error-summary'
import { FormSheet } from '@/components/ui/form-sheet'
import { ListRow } from '@/components/ui/list-row'
import { SelectField } from '@/components/ui/select-field'
import { TextField } from '@/components/ui/text-field'
import { Toggle } from '@/components/ui/toggle'
import { useFieldErrors } from '@/features/admin/use-field-errors'
import { FieldGroup } from '@/features/volunteer/components/form-fields'
import { formError } from '@/features/works/field-errors'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { createCampaign, updateCampaign } from '../../actions'
import {
  CAMPAIGN_LABEL_MAX,
  CAMPAIGN_TITLE,
  campaignForm,
  campaignSchema,
  campaignUpdateSchema,
  type CampaignField,
} from '../../schemas'
import type { CampaignFormOptions, CampaignFormValues } from '../../types'
import { useReadAgain } from './live-campaign'

const LANGUAGES = ['ru', 'kk', 'en'] as const
const WINDOWS = [
  { name: 'registration', legend: 'fieldRegistration' },
  { name: 'redeem', legend: 'fieldRedeem' },
] as const
type Moment = `${(typeof WINDOWS)[number]['name']}_${'starts' | 'ends'}_at`

/** By the names that `campaignForm` reads */
type Values = Record<Exclude<CampaignField, 'eligible_roles' | 'require_telegram'>, string> &
  Pick<CampaignFormValues, 'eligible_roles' | 'require_telegram'>

const NO_WORDS = { ru: '', kk: '', en: '' }
const NEW: CampaignFormValues = {
  title: '',
  prize_label: NO_WORDS,
  redeem_location: NO_WORDS,
  registration_starts_at: '',
  registration_ends_at: '',
  redeem_starts_at: '',
  redeem_ends_at: '',
  max_coupons: '',
  eligible_roles: ['student'],
  require_telegram: false,
  initiative_id: '',
}
const typedOf = ({ prize_label: prize, redeem_location: place, ...rest }: CampaignFormValues): Values => ({
  slug: '',
  school_id: '',
  'prize_label.ru': prize.ru,
  'prize_label.kk': prize.kk,
  'prize_label.en': prize.en,
  'redeem_location.ru': place.ru,
  'redeem_location.kk': place.kk,
  'redeem_location.en': place.en,
  ...rest,
})
function formOf(values: Values): FormData {
  const form = new FormData()
  for (const [name, value] of Object.entries(values))
    for (const one of [value].flat()) if (one !== false) form.append(name, one === true ? 'on' : one)
  return form
}
const changedIn = (before: Values, after: Values) =>
  (Object.keys(before) as CampaignField[]).filter((name) => String(before[name]) !== String(after[name]))

/** Where the list of mistakes leads; the tests use it too */
const idOf = (name: CampaignField) => `campaign-field-${name}`
/** `2026-12-28T08:00` in two fields. While one of them is empty the other is kept, and the check says what is missing. */
const halves = (at: string) => at.split('T').concat('') as [date: string, time: string]
const joined = (date: string, time: string) => (date || time ? `${date}T${time}` : '')
const timeIsMissing = (at: string) => {
  const [date, time] = halves(at)
  return Boolean(date && !time)
}

type CampaignFormProps = {
  options: CampaignFormOptions
  /** The one that is changed: its address and its school stay. Without it a new one. */
  campaign?: { id: string; settings: CampaignFormValues }
  sheet: SheetState
}

/** «Новая кампания» and «Изменить» (P6-S1): the fields of docs/04 §7.2, every refusal at its field. */
export function CampaignForm({ options, campaign, sheet }: CampaignFormProps) {
  const t = useTranslations('launch.admin')
  const tCommon = useTranslations('common')
  const tSchool = useTranslations('teacher.school')
  const tForm = useTranslations('volunteer.form')
  const tSchools = useTranslations('admin.schools')
  const tUi = useTranslations('ui')
  const tAll = useTranslations()
  const [pending, act] = useAct()
  const { errors, refused, edited, retry, onError } = useFieldErrors<CampaignField>({})
  const [asking, setAsking] = useState(false)
  const discarded = useRef(false)

  const onlySchool = options.schools.length === 1 ? options.schools[0]!.id : ''
  const stored = campaign ? typedOf(campaign.settings) : { ...typedOf(NEW), school_id: onlySchool }
  const [values, setValues] = useState(stored)
  // A colleague has saved meanwhile: their values, with what was typed here on top of them
  const [seen, setSeen] = useState(stored)
  if (changedIn(seen, stored).length > 0) {
    setSeen(stored)
    setValues({ ...stored, ...Object.fromEntries(changedIn(seen, values).map((name) => [name, values[name]])) })
  }
  const dirty = changedIn(stored, values).length > 0

  const set = <Name extends CampaignField>(name: Name, value: Values[Name]) => {
    setValues((all) => ({ ...all, [name]: value }))
    edited(name)
  }
  const chooseSchool = (id: string) => {
    set('school_id', id)
    set('initiative_id', '') // an action of the other school
  }
  const setRole = (role: string, on: boolean) =>
    set('eligible_roles', on ? [...values.eligible_roles, role] : values.eligible_roles.filter((one) => one !== role))

  const submit = () => {
    retry()
    const form = formOf(values)
    const { error } = (campaign ? campaignUpdateSchema : campaignSchema).safeParse(campaignForm(form))
    if (error) return void onError(formError(error))
    if (!campaign) return act(() => createCampaign(form), { onError }) // leads to the page of the campaign
    return act(() => updateCampaign(campaign.id, form), { done: tUi('saved'), onOk: sheet.onClose, onError })
  }

  const labels: Record<CampaignField, string> = {
    slug: t('fieldSlug'),
    school_id: tAll('launch.profile.school'),
    title: t('fieldTitle'),
    'prize_label.ru': `${t('fieldPrize')} · ${tCommon('localeIn.ru')}`,
    'prize_label.kk': `${t('fieldPrize')} · ${tCommon('localeIn.kk')}`,
    'prize_label.en': `${t('fieldPrize')} · ${tCommon('localeIn.en')}`,
    'redeem_location.ru': `${t('fieldLocation')} · ${tCommon('localeIn.ru')}`,
    'redeem_location.kk': `${t('fieldLocation')} · ${tCommon('localeIn.kk')}`,
    'redeem_location.en': `${t('fieldLocation')} · ${tCommon('localeIn.en')}`,
    registration_starts_at: `${t('fieldRegistration')} · ${t('fieldStart')}`,
    registration_ends_at: `${t('fieldRegistration')} · ${t('fieldEnd')}`,
    redeem_starts_at: `${t('fieldRedeem')} · ${t('fieldStart')}`,
    redeem_ends_at: `${t('fieldRedeem')} · ${t('fieldEnd')}`,
    max_coupons: t('fieldStock'),
    eligible_roles: t('fieldRoles'),
    require_telegram: t('fieldTelegram'),
    initiative_id: t('fieldInitiative'),
  }
  const wrong = (Object.keys(labels) as CampaignField[])
    .filter((name) => refused[name])
    .map((name) => ({
      fieldId: name.endsWith('_at') && timeIsMissing(String(values[name])) ? `${idOf(name)}-time` : idOf(name),
      message: labels[name],
    }))

  const text = (name: Exclude<CampaignField, 'eligible_roles' | 'require_telegram'>) => ({
    id: idOf(name),
    label: labels[name],
    error: errors[name],
    value: values[name],
    onChange: (e: { target: { value: string } }) => set(name, e.target.value),
    'data-testid': idOf(name),
  })
  const words = (name: 'prize_label' | 'redeem_location', legend: string) => (
    <FieldGroup legend={legend} hint={t('labelHint')}>
      <div className="flex flex-col gap-3">
        {LANGUAGES.map((language) => (
          <TextField
            key={language}
            {...text(`${name}.${language}`)}
            label={tCommon(`localeIn.${language}`)}
            optional={language !== 'ru'}
            maxLength={CAMPAIGN_LABEL_MAX}
          />
        ))}
      </div>
    </FieldGroup>
  )
  const moment = (name: Moment, label: string) => (
    <MomentField
      id={idOf(name)}
      label={label}
      error={errors[name]}
      value={values[name]}
      onChange={(at) => set(name, at)}
    />
  )
  const actions = options.initiatives.filter(({ schoolId }) => campaign || schoolId === values.school_id)

  return (
    <>
      <FormSheet
        {...sheet}
        onClose={dirty ? () => setAsking(true) : sheet.onClose}
        size="tall"
        width={640}
        title={t(campaign ? 'cardSettings' : 'newCampaign')}
        submitLabel={t(campaign ? 'save' : 'create')}
        submitTestId="campaign-save"
        pending={pending}
        onSubmit={submit}
        data-testid="campaign-form"
      >
        <ErrorSummary title={tSchools('fieldsToCheck', { n: wrong.length })} errors={wrong} />
        {!campaign && (
          <>
            <TextField
              {...text('slug')}
              hint={tSchools('slugHint')}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            <SelectField
              id={idOf('school_id')}
              label={labels.school_id}
              placeholder={tSchool('choose')}
              options={options.schools.map(({ id, name }) => ({ value: id, label: name }))}
              value={values.school_id}
              onChange={chooseSchool}
              error={errors.school_id}
              data-testid={idOf('school_id')}
            />
          </>
        )}
        <TextField {...text('title')} maxLength={CAMPAIGN_TITLE.max} />
        {words('prize_label', t('fieldPrize'))}
        {words('redeem_location', t('fieldLocation'))}
        {WINDOWS.map(({ name, legend }) => (
          <FieldGroup key={name} legend={t(legend)}>
            <div className="flex flex-col gap-3">
              {moment(`${name}_starts_at`, t('fieldStart'))}
              {moment(`${name}_ends_at`, t('fieldEnd'))}
            </div>
          </FieldGroup>
        ))}
        <TextField
          {...text('max_coupons')}
          hint={t('fieldStockHint')}
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
        />
        <FieldGroup legend={labels.eligible_roles} error={errors.eligible_roles}>
          {(['student', 'teacher'] as const).map((role, i) => {
            const checked = values.eligible_roles.includes(role)
            return (
              <Checkbox
                key={role}
                id={i === 0 ? idOf('eligible_roles') : undefined}
                label={tCommon(`role.${role}`)}
                checked={checked}
                disabled={checked && values.eligible_roles.length === 1} // somebody has to get them
                onChange={(e) => setRole(role, e.target.checked)}
                data-testid={`${idOf('eligible_roles')}-${role}`}
              />
            )
          })}
        </FieldGroup>
        {/* The wrapper makes it the last row of its group, without a divider */}
        <div>
          <ListRow
            label={labels.require_telegram}
            sublabel={t('telegramHint')}
            trailing="toggle"
            trailingContent={
              <Toggle
                id={idOf('require_telegram')}
                checked={values.require_telegram}
                onCheckedChange={(on) => set('require_telegram', on)}
                data-testid={idOf('require_telegram')}
              />
            }
          />
        </div>
        <SelectField
          id={idOf('initiative_id')}
          label={labels.initiative_id}
          options={[
            { value: '', label: t('noInitiative') },
            ...actions.map(({ id, title }) => ({ value: id, label: title })),
          ]}
          value={values.initiative_id}
          onChange={(id) => set('initiative_id', id)}
          error={errors.initiative_id}
          data-testid={idOf('initiative_id')}
        />
        {!campaign && <p className="text-small text-muted">{t('fixedNote')}</p>}
      </FormSheet>
      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        art="document"
        title={tForm('discardTitle')}
        body={tForm('discardBody')}
        confirmLabel={tForm('discardConfirm')}
        cancelLabel={tForm('discardStay')}
        onConfirm={() => {
          discarded.current = true
          setAsking(false)
        }}
        // One after the other: each hands the focus back to what has opened it
        onAfterClose={() => {
          if (discarded.current) sheet.onClose()
        }}
        data-testid="campaign-discard"
      />
    </>
  )
}

type MomentFieldProps = {
  id: string
  label: string
  error?: string
  value: string
  onChange: (at: string) => void
}

/** A day and a time that belong together, with one message, which stands at the half that is missing. */
function MomentField({ id, label, error, value, onChange }: MomentFieldProps) {
  const t = useTranslations('teacher.school')
  const [date, time] = halves(value)
  const atTime = timeIsMissing(value)
  return (
    <DateTimeField
      legend={label}
      // A label of two lines pushes its own field down: both stand on one line all the same
      className={error ? undefined : 'items-end'}
      start={{
        id,
        type: 'date',
        label,
        value: date,
        error: atTime ? undefined : error,
        onChange: (e) => onChange(joined(e.target.value, time)),
      }}
      end={{
        id: `${id}-time`,
        type: 'time',
        label: t('time'),
        value: time,
        error: atTime ? error : undefined,
        onChange: (e) => onChange(joined(date, e.target.value)),
      }}
    />
  )
}

type EditCampaignProps = Required<Pick<CampaignFormProps, 'campaign' | 'options'>>

export function EditCampaign({ campaign, options }: EditCampaignProps) {
  const t = useTranslations('launch.admin')
  const { value, show, sheet } = useSheet<true>()
  const readAgain = useReadAgain()
  return (
    <>
      <Button
        variant="soft"
        size="md"
        className="self-start"
        onClick={() => {
          show(true)
          readAgain() // the form sends every field: old ones would undo what a colleague has saved
        }}
        data-testid="campaign-settings-edit"
      >
        {t('edit')}
      </Button>
      {value && <CampaignForm campaign={campaign} options={options} sheet={sheet} />}
    </>
  )
}

/** The only ink button of the list (P6-S1) */
export function NewCampaign({ options }: { options: CampaignFormOptions }) {
  const t = useTranslations('launch.admin')
  const { value, show, sheet } = useSheet<true>()
  return (
    <>
      <Button size="md" onClick={() => show(true)} data-testid="campaign-new">
        {t('newCampaign')}
      </Button>
      {value && <CampaignForm options={options} sheet={sheet} />}
    </>
  )
}
