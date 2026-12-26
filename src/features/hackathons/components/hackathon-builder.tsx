'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { ActionBar } from '@/components/shell/action-bar'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { DateTimeField } from '@/components/ui/date-time-field'
import { ErrorSummary } from '@/components/ui/error-summary'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SelectField } from '@/components/ui/select-field'
import { Stepper } from '@/components/ui/stepper'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import { useToast } from '@/components/ui/toast'
import { Toggle } from '@/components/ui/toggle'
import { useFieldErrors } from '@/features/admin/use-field-errors'
import { FieldGroup } from '@/features/volunteer/components/form-fields'
import { useMessage } from '@/i18n/use-message'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useLeaveGuard } from '@/lib/use-leave-guard'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'
import { deleteHackathon, saveHackathon } from '../actions'
import {
  checkHackathon,
  HACKATHON_DESCRIPTION_MAX,
  HACKATHON_SUMMARY_MAX,
  HACKATHON_TITLE,
  TEAM_SIZE,
} from '../schemas'
import type { HackathonFormValues, HackathonStatus } from '../types'
import { hackathonHref } from '../view'
import { useFilledEarly, type Filled } from './use-filled-early'

export type HackathonBuilderProps = {
  start: HackathonFormValues
  /** null for a new one */
  status: HackathonStatus | null
  partners: { id: string; name: string }[]
  /** What may no longer change in this status */
  locked: readonly (keyof HackathonFormValues)[]
  /** The clock of Almaty when the page was made: `2026-12-20T10:00` */
  now: string
  /** Where the X leads */
  exit: string
}

const FORM = 'hb-form'
type Field = Exclude<keyof HackathonFormValues, 'id'>
/** In tests, and where the list of mistakes leads; top to bottom */
const FIELD_ID: Record<Field, string> = {
  title: 'hb-title',
  summary: 'hb-summary',
  description: 'hb-description',
  registrationOpensAt: 'hb-reg-from',
  registrationClosesAt: 'hb-reg-to',
  startsAt: 'hb-start',
  endsAt: 'hb-end',
  submissionDeadline: 'hb-deadline',
  minTeamSize: 'hb-min',
  maxTeamSize: 'hb-max',
  maxTeams: 'hb-max-teams',
  partnerId: 'hb-partner',
  visibility: 'hb-visibility-school',
}
const FIELDS = Object.keys(FIELD_ID) as Field[]
const changedIn = (before: Typed, after: Typed) => FIELDS.filter((name) => before[name] !== after[name])
/** These say what to do but not where: in the list of mistakes the name of the field stands before them. */
const NAMELESS = [
  'errors.invalid_input',
  'hackathons.builder.errDate',
  'hackathons.builder.errSize',
  'hackathons.builder.errMaxTeams',
  'hackathons.builder.errLocked',
  'hackathons.builder.errRegistrationPast',
] as const
type Moment = 'registrationOpensAt' | 'registrationClosesAt' | 'startsAt' | 'endsAt' | 'submissionDeadline'
/** «Максимум команд» as it stands in the field: letters are a mistake with words, not a limit that disappears. */
type Typed = Omit<HackathonFormValues, 'maxTeams'> & { maxTeams: string }

const typedOf = (v: HackathonFormValues): Typed => ({ ...v, maxTeams: String(v.maxTeams ?? '') })
const valuesOf = (v: Typed): HackathonFormValues => {
  const limit = v.maxTeams.trim()
  return { ...v, maxTeams: limit === '' ? null : /^\d+$/.test(limit) ? Number(limit) : NaN }
}

/** `2026-12-20T10:00` in two fields. While one of them is empty the other is kept, and the check says what is missing. */
const halves = (at: string) => at.split('T').concat('') as [date: string, time: string]
const joined = (date: string, time: string) => (date || time ? `${date}T${time}` : '')

/** The links of the summary put the focus into the field; as real links they would fill the browser's history. */
const toField = (event: MouseEvent) => {
  const link = (event.target as Element).closest('a')
  if (!link) return
  event.preventDefault()
  document.getElementById(link.hash.slice(1))?.focus()
}
/** Enter in a number field first takes the number over, as leaving the field does */
const onKeyDown = (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || event.target.type !== 'number') return
  event.preventDefault()
  event.target.blur()
  event.target.focus()
}

/** «Новый хакатон» and «Изменить хакатон» (P4-S13), in the pattern of the action's form (docs/02 §7.19, §7.34). */
export function HackathonBuilder({ start, status, partners, locked, now, exit }: HackathonBuilderProps) {
  const t = useTranslations('hackathons.builder')
  const tStaff = useTranslations('teacher.initiatives')
  const tDiscard = useTranslations('volunteer.form')
  const tSchools = useTranslations('admin.schools')
  const tUi = useTranslations('ui')
  const message = useMessage()
  const router = useRouter()
  const toast = useToast()
  const [pending, run] = useRun()

  const stored = typedOf(start)
  const [typed, setTyped] = useState(stored)
  // A colleague has saved meanwhile: their values, with what was typed here on top of them
  const [seen, setSeen] = useState(stored)
  if (changedIn(seen, stored).length > 0) {
    setSeen(stored)
    setTyped({ ...stored, ...Object.fromEntries(changedIn(seen, typed).map((name) => [name, typed[name]])) })
  }
  const [openNow, setOpenNow] = useState(false)
  // What the status has locked shows what the database has, also when that happened while the form was open
  const values: Typed = { ...typed, ...Object.fromEntries(locked.map((name) => [name, stored[name]])) }
  const { errors, refused, edited, retry, onError } = useFieldErrors<Field>({})
  /** The answer is under way, or the page is about to go: nothing is left to ask about */
  const [leaving, setLeaving] = useState(false)
  const [asking, setAsking] = useState(false)
  const deleting = useSheet<true>()
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)

  const changed = changedIn(stored, values)
  const dirty = !leaving && (openNow || changed.length > 0)
  const release = useLeaveGuard({ dirty, asking, onBack: () => setAsking(true) })

  const set = <K extends Field>(name: K, value: Typed[K]) => {
    disarm() // buttons and switches fire no `input` event
    setTyped((all) => ({ ...all, [name]: value }))
    edited(name)
    if (name === 'maxTeamSize') edited('minTeamSize') // «Минимум не может быть больше максимума»
  }
  useFilledEarly(form, FORM, ({ name, value }: Filled) => {
    const [field, part] = name.split('.') as [Moment | 'title' | 'summary' | 'description' | 'maxTeams', string?]
    if (!part) return set(field, value)
    setTyped((all) => {
      const [date, time] = halves(all[field])
      return { ...all, [field]: part === 'date' ? joined(value, time) : joined(date, value) }
    })
  })

  /** An action that leads to another page when it succeeds. The page takes the place of the form in the history. */
  const send = async (action: () => ReturnType<typeof saveHackathon>, done: string, onRefused: typeof onError) => {
    const { scrollY } = window
    let left = false
    setLeaving(true)
    await release()
    await run(
      async () => {
        const result = await action()
        if (result.ok) return
        const { error } = result
        if (!onRefused(error)) toast.show({ message: message(error.key, error.values), tone: 'error' })
        if ('savedId' in result && result.savedId) {
          left = true
          router.replace(hackathonHref(result.savedId))
        }
      },
      {
        onRedirect: () => {
          left = true
          deleting.close() // said in an open sheet, it would go with the sheet
          toast.show({ message: done })
        },
      },
    )
    if (left) return
    setLeaving(false)
    // `release` went one step back in the history, and a moment later the browser scrolls to where that step was made
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!form.current) return // another page is there by now
        const wrong = form.current.querySelector('[aria-invalid="true"]')
        if (wrong) wrong.scrollIntoView({ block: 'center' })
        else window.scrollTo({ top: scrollY })
      }),
    )
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (pending || leaving) return
    retry()
    arm()
    const sent = valuesOf(values)
    const [first, ...more] = Object.entries(checkHackathon(sent)).map(([field, error]) => ({ field, ...error }))
    if (first) return void onError({ ...first, more })
    const openRegistrationNow = status === null && openNow && !opensLater
    void send(
      () => saveHackathon({ ...sent, openRegistrationNow, ...(status !== null && { changed }) }),
      status === null ? t('published') : tUi('saved'),
      onError,
    )
  }
  const leave = () => {
    setLeaving(true)
    setAsking(false)
    void release().then(() => router.replace(exit))
  }

  const loading = pending || leaving
  const labels: Record<Field, string> = {
    title: t('title'),
    summary: t('summary'),
    description: t('description'),
    registrationOpensAt: t('registrationFrom'),
    registrationClosesAt: t('registrationTo'),
    startsAt: t('start'),
    endsAt: t('end'),
    submissionDeadline: t('deadline'),
    minTeamSize: t('minSize'),
    maxTeamSize: t('maxSize'),
    maxTeams: t('maxTeams'),
    partnerId: t('partner'),
    visibility: t('visibility'),
  }
  const title = t(status === null ? 'newTitle' : 'editTitle')
  /** Opened before its window, the registration would call a whole school to a button that does not work yet. */
  const opensLater = values.registrationOpensAt > now
  const nameless: string[] = NAMELESS.map((key) => message(key))
  const wrong = FIELDS.flatMap((name) => {
    const text = refused[name]
    if (!text) return []
    const [date, time] = halves(String(values[name] ?? ''))
    const atTime = name.endsWith('At') || name === 'submissionDeadline' ? Boolean(date && !time) : false
    return [
      {
        fieldId: atTime ? `${FIELD_ID[name]}-time` : FIELD_ID[name],
        message: nameless.includes(text) ? `${labels[name]} · ${text}` : text,
      },
    ]
  })
  const field = (name: Field) => ({
    id: FIELD_ID[name],
    name,
    label: labels[name],
    disabled: locked.includes(name),
    'data-testid': FIELD_ID[name],
  })
  const moment = (name: Moment, hint?: string) => (
    <MomentField
      {...field(name)}
      hint={hint}
      error={errors[name]}
      // The calendar begins today; what is stored may lie in the past
      min={status === null ? now.slice(0, 10) : undefined}
      value={values[name]}
      onChange={(at) => set(name, at)}
    />
  )

  return (
    <FocusedPage>
      <AppHeader variant="focused" title={title} close={dirty ? () => setAsking(true) : exit} />
      <form
        ref={form}
        id={FORM}
        noValidate
        onSubmit={onSubmit}
        onInput={disarm}
        onKeyDown={onKeyDown}
        className="mx-auto w-full max-w-reading px-page pb-2"
        data-testid={FORM}
      >
        <div className="flex flex-col gap-5 pt-2 lg:pt-6">
          <h1 className="text-title lg:text-title-xl">{title}</h1>
          <ErrorSummary errors={wrong} onClick={toField} title={tSchools('fieldsToCheck', { n: wrong.length })} />
          {locked.length > 0 && (
            <Notice tone="info" data-testid="hb-locked">
              {t(locked.includes('endsAt') ? 'lockedOver' : 'lockedRunning')}
            </Notice>
          )}

          <TextField
            {...field('title')}
            hint={t('titleHint')}
            error={errors.title}
            value={values.title}
            maxLength={HACKATHON_TITLE.max}
            enterKeyHint="next"
            onChange={(e) => set('title', e.target.value)}
          />
          <TextArea
            {...field('summary')}
            error={errors.summary}
            optional
            counter={HACKATHON_SUMMARY_MAX}
            value={values.summary}
            onChange={(e) => set('summary', e.target.value)}
          />
          <TextArea
            {...field('description')}
            hint={t('descriptionHint')}
            error={errors.description}
            optional
            counter={HACKATHON_DESCRIPTION_MAX}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
          />

          {moment('registrationOpensAt')}
          {moment('registrationClosesAt', t('registrationHint'))}
          {moment('startsAt')}
          {moment('endsAt')}
          {moment('submissionDeadline', t('deadlineHint'))}

          <FieldGroup legend={t('teamSize')} error={errors.minTeamSize ?? errors.maxTeamSize}>
            <div className="flex flex-col gap-3">
              {(['minTeamSize', 'maxTeamSize'] as const).map((name) => (
                <Stepper
                  key={name}
                  {...field(name)}
                  min={TEAM_SIZE.min}
                  max={TEAM_SIZE.max}
                  value={values[name]}
                  onChange={(size) => set(name, size)}
                  aria-invalid={errors[name] ? true : undefined}
                />
              ))}
            </div>
          </FieldGroup>
          <TextField
            {...field('maxTeams')}
            error={errors.maxTeams}
            inputMode="numeric"
            autoComplete="off"
            maxLength={5}
            enterKeyHint="next"
            value={values.maxTeams}
            onChange={(e) => set('maxTeams', e.target.value)}
          />

          {partners.length > 0 && (
            <SelectField
              {...field('partnerId')}
              options={[
                { value: '', label: tStaff('form.noPartner') },
                ...partners.map((partner) => ({ value: partner.id, label: partner.name })),
              ]}
              value={values.partnerId ?? ''}
              onChange={(partner) => set('partnerId', partner || null)}
              error={errors.partnerId}
            />
          )}
          <FieldGroup legend={labels.visibility}>
            <SegmentedControl
              semantics="radio"
              aria-label={labels.visibility}
              options={[
                { value: 'school', label: t('visibilitySchool'), testId: 'hb-visibility-school' },
                { value: 'public', label: t('visibilityPublic'), testId: 'hb-visibility-public' },
              ]}
              value={values.visibility}
              onChange={(visibility) => set('visibility', visibility as HackathonFormValues['visibility'])}
              data-testid="hb-visibility"
            />
          </FieldGroup>
          {status === null && (
            // The wrapper makes it the last row of its group, without a divider
            <div>
              <ListRow
                label={t('openNow')}
                sublabel={t(opensLater ? 'openNowLater' : 'openNowHint')}
                trailing="toggle"
                trailingContent={
                  <Toggle
                    checked={openNow && !opensLater}
                    disabled={opensLater}
                    onCheckedChange={setOpenNow}
                    data-testid="hb-open-now"
                  />
                }
              />
            </div>
          )}
          {status === 'announced' && (
            <Button
              variant="ghost"
              className="self-start"
              disabled={loading}
              onClick={() => deleting.show(true)}
              data-testid="hb-delete"
            >
              {t('delete')}
            </Button>
          )}
        </div>

        <ActionBar
          className="-mx-page mt-4 md:mx-0"
          primary={
            <Button type="submit" block loading={loading && !deleting.value} data-testid="hb-publish">
              {t(status === null ? 'publish' : 'save')}
            </Button>
          }
        />
      </form>

      {deleting.value && (
        <ConfirmSheet
          {...deleting.sheet}
          art="trophy"
          title={t('deleteConfirm')}
          body={t('deleteConfirmBody')}
          confirmLabel={t('delete')}
          onConfirm={() =>
            send(
              () => deleteHackathon({ id: start.id }),
              t('deleted'),
              ({ key }) => {
                if (key !== 'errors.generic') deleting.close() // asking again would not help
                return false
              },
            )
          }
          data-testid="hb-delete-sheet"
        />
      )}
      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        art="document"
        title={tDiscard('discardTitle')}
        body={tDiscard('discardBody')}
        confirmLabel={tDiscard('discardConfirm')}
        cancelLabel={tDiscard('discardStay')}
        onConfirm={leave}
        data-testid="hb-discard"
      />
    </FocusedPage>
  )
}

type MomentFieldProps = {
  id: string
  name: string
  label: string
  hint?: string
  error?: string
  min?: string
  disabled: boolean
  value: string
  onChange: (at: string) => void
}

/** A day and a time that belong together: one hint and one message, which stands at the half that is missing. */
function MomentField({ id, name, label, hint, error, value, onChange, disabled, min }: MomentFieldProps) {
  const t = useTranslations('teacher.school')
  const hintId = useId()
  const [date, time] = halves(value)
  const atTime = Boolean(date && !time)
  const half = (part: 'date' | 'time', halfId: string) => ({
    id: halfId,
    name: `${name}.${part}`,
    disabled,
    error: atTime === (part === 'time') ? error : undefined,
    'aria-describedby': hint ? hintId : undefined,
    'data-testid': halfId,
  })
  return (
    <div>
      <DateTimeField
        legend={label}
        // A label of two lines (Kazakh on a phone) pushes its own field down: both stand on one line all the same
        className={error ? undefined : 'items-end'}
        start={{
          ...half('date', id),
          type: 'date',
          label,
          min,
          value: date,
          onChange: (e) => onChange(joined(e.target.value, time)),
        }}
        end={{
          ...half('time', `${id}-time`),
          type: 'time',
          label: t('time'),
          value: time,
          onChange: (e) => onChange(joined(date, e.target.value)),
        }}
      />
      {hint && (
        <p id={hintId} className="mt-1.5 text-small text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}
