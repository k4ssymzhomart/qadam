'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { ActionBar } from '@/components/shell/action-bar'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { DateTimeField } from '@/components/ui/date-time-field'
import { ErrorSummary } from '@/components/ui/error-summary'
import { Notice } from '@/components/ui/notice'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SelectField } from '@/components/ui/select-field'
import { Stepper } from '@/components/ui/stepper'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import { useToast } from '@/components/ui/toast'
import { useFieldErrors } from '@/features/admin/use-field-errors'
import { useAct } from '@/lib/use-act'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useLeaveGuard } from '@/lib/use-leave-guard'
import { saveInitiative } from '../actions'
import type { CardWords } from '../card-date'
import {
  changedFields,
  FIELD_ORDER,
  formSteps,
  isAnnounced,
  payloadOf,
  rebase,
  sameValues,
  shownFields,
  type FormField,
  type FormOrganiser,
  type FormValues,
} from '../form-values'
import type { SavedInitiative } from '../schemas'
import type { InitiativeFormat, InitiativeStatus, PartnerOption, PersonOption } from '../types'
import {
  CapacityField,
  CategoryField,
  CoordinatorsField,
  FieldGroup,
  GradesField,
  RequiredCheck,
  ToggleRow,
} from './form-fields'
import { FormPreview } from './form-preview'
import { ProposalSent } from './proposal-sent'

export type InitiativeFormProps = {
  /** The student proposes («ты»), the school publishes («вы») */
  audience: 'student' | 'staff'
  /** null = nothing saved yet */
  id: string | null
  status: InitiativeStatus | null
  /** How many have a place already */
  registered: number
  start: FormValues
  /** `updated_at` of the stored action: a newer one brings somebody else's changes under what is typed here */
  version?: string
  /** YYYY-MM-DD in Almaty: the calendar begins here */
  today: string
  /** Where the X leads */
  exit: string
  /** Where the saved action is to be seen */
  saved: string
  /** Why the teacher sent the proposal back */
  returnedReason: string | null
  curators: PersonOption[]
  students: PersonOption[]
  partners: PartnerOption[]
  /** The school_admin and the admin: «Организатор: школа» */
  mayActAsSchool: boolean
  organiser: FormOrganiser
  words: CardWords
}

const ID = 'initiative-form'
const INTENT = { send: 'submit', publish: 'publish', approve: 'publish', draft: 'draft', save: 'draft' } as const
type Step = keyof typeof INTENT
/** The links of the summary put the focus into the field; as real links they would fill the browser's history. */
const toField = (event: MouseEvent) => {
  const link = (event.target as Element).closest('a')
  if (!link) return
  event.preventDefault()
  document.getElementById(link.hash.slice(1))?.focus()
}
/** The text fields. A number is kept by its `Stepper`, a choice or a tick by `tickedEarly`. */
const TYPED = ['title', 'description', 'date', 'startTime', 'location', 'onlineUrl'] as const satisfies FormField[]
/**
 * The choices and ticks a person has made before React runs. They are read during the render that takes the page over
 * (after it the page shows what the state says), and tapped again when it is done.
 */
const tickedEarly = () =>
  [...document.querySelectorAll<HTMLInputElement>(`[data-testid="${ID}"] :is([type="radio"], [type="checkbox"])`)]
    .filter((box) => box.checked !== box.defaultChecked && (box.checked || box.type === 'checkbox'))
    .map((box) => {
      const { checked } = box
      return () => {
        box.checked = !checked // or the tap would change nothing, and React would not hear of it
        box.click()
      }
    })
const never = () => () => {}
const FORMATS: readonly InitiativeFormat[] = ['offline', 'online', 'hybrid']
/** Fields whose mistake is named at another one */
const NAMED_AT: Partial<Record<FormField, FormField>> = { startTime: 'date', gradeMin: 'gradeMax' }

/** «Новая акция» (docs/02 §7.19): the builder of the school, the proposal of a student, and both again to edit. */
export function InitiativeForm({
  audience,
  id: savedId,
  status,
  registered,
  start,
  version,
  today,
  exit,
  saved,
  returnedReason,
  curators,
  students,
  partners,
  mayActAsSchool,
  organiser,
  words,
}: InitiativeFormProps) {
  const t = useTranslations('volunteer')
  const tForm = useTranslations('volunteer.form')
  const tStaff = useTranslations('teacher.initiatives')
  const tSchools = useTranslations('admin.schools')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const toast = useToast()
  const staff = audience === 'staff'

  const [values, setValues] = useState(start)
  /** What the database has. A refused publication leaves a draft, and the next attempt goes on with it. */
  const [stored, setStored] = useState({ id: savedId, values: start })
  const [seen, setSeen] = useState(version)
  if (seen !== version) {
    setSeen(version)
    setStored({ id: savedId, values: start })
    setValues(rebase(stored.values, values, start))
  }
  /** The id of a new action, the same in every attempt; without it (http on a phone) the database chooses one */
  const [newId] = useState(() => globalThis.crypto?.randomUUID?.())
  const [pressed, setPressed] = useState<Step>()
  const [done, setDone] = useState<'leaving' | 'sent'>()
  const [asking, setAsking] = useState(false)
  const [pending, act] = useAct()
  const { errors, refused, edited, retry, onError } = useFieldErrors<FormField>({})
  const form = useRef<HTMLFormElement>(null)
  const draftToast = useRef(0)
  const { arm, disarm } = useFocusInvalid(form)

  const dirty = !done && !sameValues(values, stored.values)
  const release = useLeaveGuard({ dirty, asking, onBack: () => setAsking(true) })

  const set = <K extends FormField>(field: K, value: FormValues[K]) => {
    disarm() // buttons and switches fire no `input` event
    setValues((all) => ({ ...all, [field]: value }))
    edited(NAMED_AT[field] ?? field)
  }
  // On a slow line the form can be filled in long before React runs; what is typed is only in the DOM (as in SearchField)
  const hydrating = useSyncExternalStore(
    never,
    () => false,
    () => true,
  )
  const [early] = useState(() => (hydrating && typeof document !== 'undefined' ? tickedEarly() : []))
  const adopt = useEffectEvent(() => {
    for (const name of TYPED) {
      const input = form.current?.elements.namedItem(`${ID}-${name}`) as HTMLInputElement | null | undefined
      if (input && input.value !== values[name]) set(name, input.value)
    }
    for (const tapAgain of early) tapAgain()
  })
  useEffect(() => adopt(), [])
  const field = (name: FormField) => ({ id: `${ID}-${name}`, 'data-testid': `${ID}-${name}` })
  const shown = shownFields(values)
  const announced = status === 'published' && registered > 0 && isAnnounced(stored.values, values)
  const { primary, secondary } = formSteps(audience, status)
  const label: Record<Step, string> = {
    send: t('sendToTeacher'),
    publish: tStaff('publish'),
    approve: tStaff('approve'),
    draft: tForm('saveDraft'),
    save: tForm('save'),
  }

  const leave = (href: string) => void release().then(() => router.replace(href))
  const finish = (tapped: Step, { status: now, coordinatorsFailed }: SavedInitiative, sent: FormValues) => {
    // An attempt whose answer was lost had published or sent it: «Черновик сохранён» would not be true
    const step = tapped === 'draft' && now !== 'draft' ? primary : tapped
    setDone(step === 'send' ? 'sent' : 'leaving')
    if (step === 'send') return void release()
    if (step === 'publish' || step === 'approve') {
      toast.show({ message: tStaff(step === 'publish' ? 'published' : 'approved') })
      if (coordinatorsFailed > 0)
        toast.show({ message: tStaff('coordinatorsFailed', { n: coordinatorsFailed }), tone: 'error' })
    } else if (step === 'save') toast.show({ message: tUi('saved') })
    // Coordinators get their status with the publication: a draft has nowhere to keep them
    else toast.show({ message: sent.coordinatorIds.length > 0 ? tStaff('draftNoCoordinators') : tForm('draftSaved') })
    leave(saved)
  }

  const submit = (step: Step) => {
    if (pending || done) return
    setPressed(step)
    toast.dismiss(draftToast.current) // «Акция сохранена как черновик» must not stand beside «Акция опубликована»
    retry()
    arm()
    const sent = values
    void act(
      async () => {
        const result = await saveInitiative({
          ...payloadOf(sent),
          intent: INTENT[step],
          ...(stored.id === null ? { newId } : { id: stored.id, version, changed: changedFields(stored.values, sent) }),
        })
        if (!result.ok && 'draftId' in result && result.draftId) {
          setStored({ id: result.draftId, values: sent })
          if (status !== 'pending_approval') draftToast.current = toast.show({ message: tForm('draftKept') })
        }
        return result
      },
      { onOk: (result) => finish(step, result, sent), onError },
    )
  }
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit(primary)
  }
  /** Enter in a number field first takes the number over, as leaving the field does */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || event.target.type !== 'number') return
    event.preventDefault()
    event.target.blur()
    event.target.focus()
  }

  if (done === 'sent') return <ProposalSent />

  // One message covers the day and the time; it stands at the one that is missing
  const at: FormField = values.date && !values.startTime ? 'startTime' : 'date'
  const wrong = FIELD_ORDER.flatMap((name) => {
    const message = refused[name]
    return message ? { fieldId: `${ID}-${name === 'date' ? at : name}`, message } : []
  })
  const loading = pending || done === 'leaving'

  return (
    <FocusedPage>
      <AppHeader
        variant="focused"
        title={tForm(status ? 'editTitle' : 'newTitle')}
        close={dirty ? () => setAsking(true) : exit}
      />
      <form
        ref={form}
        noValidate
        onSubmit={onSubmit}
        onInput={disarm}
        onKeyDown={onKeyDown}
        className="mx-auto w-full max-w-reading px-page pb-2 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,var(--container-reading))_--spacing(90)] lg:justify-center lg:gap-x-12 lg:px-page-lg"
        data-testid={ID}
      >
        <div className="flex flex-col gap-5 pt-2 lg:pt-6">
          <h1 className="text-title lg:text-title-xl">{tForm(status ? 'editTitle' : 'newTitle')}</h1>
          <ErrorSummary
            errors={wrong}
            onClick={toField}
            title={staff ? tSchools('fieldsToCheck', { n: wrong.length }) : undefined}
          />
          {returnedReason && (
            <Notice tone="warning" data-testid={`${ID}-returned`}>
              {t('detail.returned', { reason: returnedReason })}
            </Notice>
          )}
          {!staff && status !== 'pending_approval' && <Notice tone="info">{tForm('proposalNote')}</Notice>}

          <TextField
            {...field('title')}
            label={tForm('title')}
            error={errors.title}
            value={values.title}
            maxLength={120}
            enterKeyHint="next"
            onChange={(e) => set('title', e.target.value)}
          />
          <TextArea
            {...field('description')}
            label={tForm('description')}
            error={errors.description}
            counter={5000}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
          />
          <CategoryField
            id={`${ID}-category`}
            value={values.category}
            onChange={(category) => set('category', category)}
            error={errors.category}
          />
          <FieldGroup legend={tForm('format')}>
            <SegmentedControl
              semantics="radio"
              aria-label={tForm('format')}
              options={FORMATS.map((value) => ({
                value,
                label: t(`format.${value}`),
                testId: `${ID}-format-${value}`,
              }))}
              value={values.format}
              onChange={(format) => set('format', format as InitiativeFormat)}
              data-testid={`${ID}-format`}
            />
          </FieldGroup>
          <DateTimeField
            legend={tForm('date')}
            start={{
              ...field('date'),
              type: 'date',
              label: tForm('date'),
              min: today,
              error: at === 'date' ? errors.date : undefined,
              value: values.date,
              onChange: (e) => set('date', e.target.value),
            }}
            end={{
              ...field('startTime'),
              type: 'time',
              label: tForm('start'),
              error: at === 'startTime' ? errors.date : undefined,
              value: values.startTime,
              onChange: (e) => set('startTime', e.target.value),
            }}
          />
          <Stepper
            {...field('durationHours')}
            label={staff ? tStaff('form.hours') : tForm('duration')}
            min={0.5}
            max={12}
            step={0.5}
            value={values.durationHours}
            onChange={(hours) => set('durationHours', hours)}
            aria-invalid={errors.durationHours ? true : undefined}
          />

          {shown.place && (
            <>
              <FieldGroup legend={tForm('place')}>
                <SegmentedControl
                  semantics="radio"
                  aria-label={tForm('place')}
                  options={[
                    { value: 'school', label: tForm('placeSchool'), testId: `${ID}-place-school` },
                    { value: 'off', label: tForm('placeOff'), testId: `${ID}-place-off` },
                  ]}
                  value={values.offCampus ? 'off' : 'school'}
                  onChange={(place) => set('offCampus', place === 'off')}
                  data-testid={`${ID}-offCampus`}
                />
              </FieldGroup>
              <TextField
                {...field('location')}
                label={tForm('location')}
                hint={tForm('locationHint')}
                error={errors.location}
                value={values.location}
                maxLength={200}
                enterKeyHint="next"
                onChange={(e) => set('location', e.target.value)}
              />
              {staff && shown.adult && (
                <RequiredCheck
                  {...field('adultOnSite')}
                  label={tStaff('adultOnSite')}
                  error={errors.adultOnSite}
                  checked={values.adultOnSite}
                  onChange={(e) => set('adultOnSite', e.target.checked)}
                />
              )}
            </>
          )}
          {shown.link && (
            <TextField
              {...field('onlineUrl')}
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoComplete="off"
              label={tForm('onlineUrl')}
              hint={tForm('onlineUrlHint')}
              error={errors.onlineUrl}
              value={values.onlineUrl}
              maxLength={500}
              enterKeyHint="next"
              onChange={(e) => set('onlineUrl', e.target.value)}
            />
          )}

          <CapacityField
            id={`${ID}-capacity`}
            value={values.capacity}
            onChange={(capacity) => set('capacity', capacity)}
            error={errors.capacity}
          />
          {shown.waitlist && (
            <ToggleRow
              label={tForm('waitlist')}
              checked={values.waitlistEnabled}
              onChange={(on) => set('waitlistEnabled', on)}
              testId={`${ID}-waitlistEnabled`}
            />
          )}
          <GradesField
            id={ID}
            min={values.gradeMin}
            max={values.gradeMax}
            onChange={(name, grade) => set(name, grade)}
            error={errors.gradeMax}
          />

          {!staff && (
            <SelectField
              {...field('preferredCuratorId')}
              label={tForm('curator')}
              optional
              options={[
                { value: '', label: tForm('curatorAny') },
                ...curators.map((c) => ({ value: c.id, label: c.name, description: c.meta ?? undefined })),
              ]}
              value={values.preferredCuratorId ?? ''}
              onChange={(curator) => set('preferredCuratorId', curator || null)}
            />
          )}
          {staff && (
            <>
              <FieldGroup legend={tStaff('form.visibility')}>
                <SegmentedControl
                  semantics="radio"
                  aria-label={tStaff('form.visibility')}
                  options={[
                    { value: 'school', label: tStaff('form.visibilitySchool'), testId: `${ID}-visibility-school` },
                    { value: 'public', label: tStaff('form.visibilityPublic'), testId: `${ID}-visibility-public` },
                  ]}
                  value={values.visibility}
                  onChange={(visibility) => set('visibility', visibility as FormValues['visibility'])}
                  data-testid={`${ID}-visibility`}
                />
              </FieldGroup>
              {/* Later the curator changes them on the page of the action */}
              {status !== 'published' && (
                <CoordinatorsField
                  id={`${ID}-coordinatorIds`}
                  value={values.coordinatorIds}
                  students={students}
                  onChange={(ids) => set('coordinatorIds', ids)}
                  error={errors.coordinatorIds}
                />
              )}
              {partners.length > 0 && (
                <SelectField
                  {...field('partnerId')}
                  label={tStaff('form.partner')}
                  optional
                  options={[
                    { value: '', label: tStaff('form.noPartner') },
                    ...partners.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                  value={values.partnerId ?? ''}
                  onChange={(partner) => set('partnerId', partner || null)}
                  error={errors.partnerId}
                />
              )}
              {mayActAsSchool && (
                <ToggleRow
                  label={tStaff('organiserSchool')}
                  checked={values.organizedBySchool}
                  onChange={(on) => set('organizedBySchool', on)}
                  testId={`${ID}-organizedBySchool`}
                />
              )}
            </>
          )}
        </div>

        {staff && (
          <FormPreview
            values={values}
            registered={registered}
            organiser={organiser}
            words={words}
            className="pt-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:pt-6"
          />
        )}

        <ActionBar
          className="-mx-page mt-4 md:mx-0"
          primary={
            <>
              {/* In the bar and not at the field: on a phone the bar covers what lies below the keyboard */}
              {announced && (
                <Notice tone="warning" data-testid={`${ID}-change-notice`}>
                  {tForm('changeNotice')}
                </Notice>
              )}
              <Button
                type="submit"
                block
                loading={loading && pressed === primary}
                disabled={loading && pressed !== primary}
                data-testid={`${ID}-submit`}
              >
                {label[primary]}
              </Button>
            </>
          }
          secondary={
            secondary && (
              <Button
                variant="ghost"
                block
                loading={loading && pressed === secondary}
                disabled={loading && pressed !== secondary}
                onClick={() => submit(secondary)}
                data-testid={`${ID}-draft`}
              >
                {label[secondary]}
              </Button>
            )
          }
        />
      </form>

      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        art="document"
        title={tForm('discardTitle')}
        body={tForm('discardBody')}
        confirmLabel={tForm('discardConfirm')}
        cancelLabel={tForm('discardStay')}
        onConfirm={() => {
          setDone('leaving')
          setAsking(false)
          leave(exit)
        }}
        data-testid={`${ID}-discard`}
      />
    </FocusedPage>
  )
}
