'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedStep } from '@/components/shell/focused-step'
import { MomentLayout } from '@/components/shell/moment-layout'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { CodeField } from '@/components/ui/code-field'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { OptionRow } from '@/components/ui/option-row'
import { Spinner } from '@/components/ui/spinner'
import { TextField } from '@/components/ui/text-field'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import type { Category } from '@/config/categories'
import { subjects, type Subject } from '@/config/subjects'
import { trackClientEvent } from '@/features/analytics/actions'
import { clearInvite, readInvite, readSegment, readSignupHint, takeNext } from '@/features/auth/device'
import { InviteCode } from '@/features/auth/schemas'
import { requestGuardianConsent, saveSignature, setCommitteeVisibility } from '@/features/privacy/actions'
import { TelegramLinkButton } from '@/features/telegram/components/telegram-link-button'
import { useMessage } from '@/i18n/use-message'
import { selfServiceRoles, type SelfServiceRole } from '@/lib/auth/routes'
import { cn } from '@/lib/cn'
import { useNewest } from '@/lib/use-newest'
import { useRun } from '@/lib/use-run'
import { checkInvite, completeOnboarding, saveInterests } from '../actions'
import {
  afterStep3,
  completeStep,
  firstUnanswered,
  isUnasked,
  lastStep,
  leftAfterSave,
  parseDraft,
  readDraft,
  writeDraft,
  type RemainingDraft,
} from '../draft'
import { addressOf, durationBucket, shortName } from '../format'
import {
  ConsentField,
  GradePicker,
  InterestsPicker,
  NameFields,
  PROBLEM_ID,
  RequiredCheckbox,
  SchoolPicker,
  SignaturePicker,
  VisibilityPicker,
  type Signature,
} from './steps'
import type { SavedStudent, School } from './types'
import { useSettled } from './use-settled'

type OnboardingFlowProps = {
  roleHint?: SelfServiceRole
  schools: School[]
  prefill: { firstName: string; lastName: string; pseudonym: string }
  /** An onboarded student, who may still have optional questions on this device. */
  saved: SavedStudent | null
  /** The password of the sign-up form does not work (src/features/auth/first-password.ts) */
  setPassword?: boolean
  /** «Связать Telegram» on the last screen: there is a bot, and this account is not linked yet */
  offerTelegram?: boolean
  terms: ReactNode
  privacy: ReactNode
}

const LEAVE = -1
const FINISH = 7
/** The first question after the student's profile is saved: there is no way back from it to step 3. */
const OPTIONAL = 4
const ART: Record<SelfServiceRole, ArtName[]> = {
  student: ['nametag', 'gradcap', 'stairs', 'compass', 'wand', 'lock'],
  teacher: ['nametag', 'envelope', 'gradcap', 'book', 'clipboard'],
  committee: ['lock', 'nametag', 'search-speech', 'scales'],
}

const noChanges = () => () => {}

/** After a finished onboarding nothing personal stays on the device. */
const clearDevice = () => {
  writeDraft(null)
  clearInvite()
}

const trackCompleted = (variant: 'full' | 'launch', openedAt: number, skipped: boolean) =>
  void trackClientEvent(
    'onboarding_completed',
    { variant, skipped_steps: skipped ? 1 : 0, duration_bucket: durationBucket(Date.now() - openedAt) },
    window.matchMedia('(display-mode: standalone)').matches,
  ).catch(() => {})

/** The device holds the draft, so the first question appears once the page has hydrated. */
export function OnboardingFlow(props: OnboardingFlowProps) {
  const raw = useSyncExternalStore<string | null | undefined>(noChanges, readDraft, () => undefined)
  if (raw === undefined)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner size={56} />
      </div>
    )
  return <Flow {...props} />
}

/** A launch account without interests has been asked nothing yet, whatever the device says */
const withoutInterests = (saved: SavedStudent | null) => Boolean(saved?.launch && saved.interests.length === 0)

/** Reads the device once, when the flow opens. */
function initialState({ roleHint, schools, prefill, saved }: OnboardingFlowProps) {
  const raw = readDraft()
  const draft = parseDraft(raw)
  const fromLaunch = withoutInterests(saved)
  const left = saved && leftAfterSave(draft, saved)
  const remaining = left ?? (saved && isUnasked(raw, fromLaunch) ? afterStep3(saved.grade) : null)
  const own = !saved && draft && !('phase' in draft) && (!roleHint || draft.role === roleHint) ? draft : null
  const role = saved ? 'student' : (roleHint ?? own?.role ?? null)
  const step = saved
    ? (remaining?.remaining[0] ?? LEAVE)
    : own
      ? Math.min(own.step, firstUnanswered(own))
      : role
        ? 1
        : 0
  return {
    saved: Boolean(saved),
    fromLaunch,
    role,
    step,
    remaining,
    picked: role ?? readSegment(),
    answers: {
      firstName: own?.firstName ?? prefill.firstName,
      lastName: own?.lastName ?? prefill.lastName,
      patronymic: own?.patronymic ?? '',
      displayName: own?.displayName ?? '',
      suggested: own?.suggested ?? '',
      consent: own?.consent ?? false,
      schoolId: own?.schoolId ?? (schools.length === 1 ? schools[0]?.id : undefined),
      joinCode: own?.joinCode ?? '',
      grade: own?.grade ?? saved?.grade,
      subjects: own?.subjects ?? ([] as Subject[]),
      inviteCode: own?.inviteCode ?? readInvite(),
      position: own?.position ?? '',
    },
  }
}
type Answers = ReturnType<typeof initialState>['answers']

type MomentProps = { settled: boolean; children: ReactNode; 'data-testid': string }
/** Full-violet screens have their own layout: focus moves to them as `FocusedStep` moves it to its heading. */
function Moment({ settled, children, ...rest }: MomentProps) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div ref={ref} tabIndex={-1} className={cn('focus:outline-hidden', !settled && 'pointer-events-none')} {...rest}>
      {children}
    </div>
  )
}

function Flow(props: OnboardingFlowProps) {
  const { schools, prefill, saved, setPassword, terms, privacy } = props
  const t = useTranslations('onboarding')
  const tSettings = useTranslations('settings')
  const tCommon = useTranslations('common')
  const tCategories = useTranslations('categories')
  const tVisibility = useTranslations('privacy.visibility')
  const message = useMessage()
  const router = useRouter()
  const [pending, run] = useRun()
  const [checking, runCheck] = useRun()

  const [initial] = useState(() => initialState(props))
  const [openedAt] = useState(() => Date.now())
  const [role, setRole] = useState(initial.role)
  const [picked, setPicked] = useState(initial.picked)
  const [step, setStep] = useState(initial.step)
  const [answers, setAnswers] = useState(initial.answers)
  const settled = useSettled(step)
  /** A problem that belongs to no field of the step */
  const [problem, setProblem] = useState<string | null>(null)
  /** «Далее» was refused on this step: the fields that are still empty say so themselves */
  const [incomplete, setIncomplete] = useState(false)
  /** The focus moves to an error on a render, and the same refusal twice would not cause one */
  const [, countSubmit] = useReducer((n: number) => n + 1, 0)
  const [codeError, setCodeError] = useState<string>()
  const patch = (p: Partial<Answers>) => {
    setAnswers((a) => ({ ...a, ...p }))
    setProblem(null)
    setCodeError(undefined)
  }

  const [remaining, setRemaining] = useState<RemainingDraft | null>(initial.remaining)
  const [codeWrong, setCodeWrong] = useState(initial.remaining?.codeWrong ?? false)
  const [verified, setVerified] = useState(saved?.verified ?? false)
  const [skipped, setSkipped] = useState(false)
  // Steps 4–6 show what the profile says until the student changes it here
  const [newInterests, setInterests] = useState<Category[]>()
  const interests = newInterests ?? saved?.interests ?? []
  const [newSignature, setSignature] = useState<Signature>()
  const signature = newSignature ?? saved?.signature ?? 'pseudonym'
  const [newPseudonym, setPseudonym] = useState<string>()
  const pseudonym = newPseudonym ?? prefill.pseudonym
  const [pseudonymError, setPseudonymError] = useState<string>()
  const [newCommittees, setCommittees] = useState<boolean>()
  const committees = newCommittees ?? saved?.committees ?? false
  const [maybeVisible, setMaybeVisible] = useState(false)
  const [visibilityNote, setVisibilityNote] = useState<string | null>(null)
  const [deputy, setDeputy] = useState(false)
  const [institution, setInstitution] = useState<string | null>(null)
  const [rules, setRules] = useState(false)

  useEffect(() => {
    // drops the answers of steps 1–3 whose reply was lost
    if (initial.saved) writeDraft(initial.remaining, initial.fromLaunch)
  }, [initial])
  useEffect(() => {
    if (step === LEAVE) router.replace(takeNext())
  }, [step, router])

  // `FocusedStep` moves the focus when its step changes; after a violet screen it is new on the page and cannot
  const shown = useRef(step)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    if (document.activeElement !== document.body) return
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
  }, [step])

  const { grade } = answers
  const { firstName, lastName } = saved ? prefill : answers
  const named = Boolean(firstName.trim() && lastName.trim())

  const open = (to: number) => {
    setProblem(null)
    setCodeError(undefined)
    setIncomplete(false)
    setVisibilityNote(null)
    setStep(to)
  }
  /** Saves the answers so far and opens the next question. */
  const goTo = (to: number, extra: Partial<Answers> = {}) => {
    if (!role) return
    writeDraft({ v: 1, role, step: to, ...answers, ...extra })
    open(to)
  }

  const codeInvalid = t('committee.codeInvalid', { brand: brand.name })
  const typedCode = useNewest(answers.inviteCode)
  const lookUp = (code: string, onValid?: () => void) =>
    runCheck(
      async () => {
        const result = await checkInvite({ code })
        if (typedCode() !== code) return // the field holds another code by now
        setProblem(null)
        if (result.ok) {
          setInstitution(result.data.institution)
          onValid?.()
        } else if (result.error.key === 'errors.invite_invalid') setCodeError(codeInvalid)
        else setProblem(message(result.error.key))
      },
      { onRedirect: clearDevice },
    )
  const checkCode = (code: string, onValid?: () => void) =>
    InviteCode.safeParse(code).success ? lookUp(code, onValid) : setCodeError(codeInvalid)
  // The code typed on /signup is checked once, as soon as its step opens; one typed here checks itself when complete.
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || role !== 'committee' || step !== 1) return
    prefilled.current = true
    if (answers.inviteCode && !codeError) lookUp(answers.inviteCode)
  })

  type Saved = { verified: boolean; already?: { grade: number } }
  const complete = (input: object, onSaved?: (data: Saved) => void) => {
    setProblem(null)
    return run(
      async () => {
        const result = await completeOnboarding({ role, firstName, lastName, ...input, ...readSignupHint() })
        if (result.ok) return onSaved?.(result.data)
        if (result.error.key !== 'errors.invite_invalid') return setProblem(message(result.error.key))
        // The code ran out since step 1 accepted it: that question is open again
        setInstitution(null)
        goTo(1)
        setCodeError(codeInvalid)
      },
      { onRedirect: clearDevice },
    )
  }

  /** Steps 4–6: each saves on its own and leaves the list; going back to one does not put it on the list again. */
  const finishStep = (done: number) => {
    const left = remaining && completeStep(remaining, done)
    setRemaining(left)
    writeDraft(left, withoutInterests(saved))
    if (grade !== undefined && done < lastStep(grade)) return open(done + 1)
    open(FINISH)
    trackCompleted(saved?.launch ? 'launch' : 'full', openedAt, skipped)
  }

  const total = role === 'student' ? (grade === undefined ? 6 : lastStep(grade)) : role === 'teacher' ? 5 : 4
  const next = (
    <Button type="submit" block loading={pending} data-testid="onb-next">
      {t('next')}
    </Button>
  )
  const skip = (label: string, onClick: () => void) => (
    <Button variant="ghost" block disabled={pending} onClick={onClick} data-testid="onb-skip">
      {label}
    </Button>
  )
  const passwordNote = setPassword && step === initial.step && (
    <Notice tone="info" data-testid="onb-set-password">
      {t('setPassword', { settings: tSettings('title'), change: tSettings('changePassword') })}
    </Notice>
  )
  const guard = (button: ReactNode) => <div className={cn('contents', !settled && 'pointer-events-none')}>{button}</div>
  /** `go` once nothing is missing on this step. */
  const whenFilled = (missing: boolean, go: () => void) => () => (missing ? setIncomplete(true) : go())
  const frame = (p: {
    title: string
    body?: ReactNode
    children: ReactNode
    onNext: () => void
    primary?: ReactNode
    secondary?: ReactNode
  }) => (
    <FocusedStep
      step={`${role}-${step}`}
      art={role ? ART[role][step - 1]! : 'nametag'}
      flow={t('role')}
      back={
        role === 'student' && step === OPTIONAL
          ? false
          : () => {
              if (!pending && !checking) open(step - 1) // the answer on its way would land on another question
            }
      }
      progress={role && step ? { total, current: step } : undefined}
      title={p.title}
      body={p.body}
      onSubmit={() => {
        if (pending || checking) return // Enter also works while the button is loading
        countSubmit()
        p.onNext()
      }}
      primary={guard(p.primary ?? next)}
      secondary={p.secondary && guard(p.secondary)}
      data-testid={`onb-step-${step}`}
    >
      {passwordNote}
      {p.children}
      {problem && (
        <Notice id={PROBLEM_ID} tone="danger" live="alert" data-testid="onb-problem">
          {problem}
        </Notice>
      )}
    </FocusedStep>
  )

  if (step === LEAVE)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner size={56} />
      </div>
    )

  if (!role || step === 0) {
    const label = { student: t('roleStudent'), teacher: t('roleTeacher'), committee: t('roleCommittee') }
    const art = { student: 'gradcap', teacher: 'clipboard', committee: 'search-speech' } as const
    return (
      <FocusedStep
        step="0"
        art="nametag"
        flow={t('role')}
        back={false}
        title={t('role')}
        onSubmit={() => {
          setRole(picked)
          open(1)
        }}
        primary={next}
        data-testid="onb-step-0"
      >
        {passwordNote}
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">{t('role')}</legend>
          {selfServiceRoles.map((r) => (
            <OptionRow
              key={r}
              type="radio"
              name="role"
              inputValue={r}
              label={label[r]}
              art={art[r]}
              checked={picked === r}
              onChange={() => setPicked(r)}
              data-testid={`onb-role-${r}`}
            />
          ))}
        </fieldset>
      </FocusedStep>
    )
  }

  const invalid = problem !== null
  const noConsent = role === 'student' ? t('consentRequired') : message('errors.terms_required')
  const consent = (
    <ConsentField
      checked={answers.consent}
      onChange={(value) => patch({ consent: value })}
      error={incomplete && !answers.consent ? noConsent : undefined}
      terms={terms}
      privacy={privacy}
    />
  )
  const schoolPicker = (legend: string) => (
    <SchoolPicker
      schools={schools}
      value={answers.schoolId}
      onChange={(schoolId) => patch({ schoolId })}
      legend={legend}
      invalid={invalid}
    />
  )

  if (role === 'student') {
    if (step === 1)
      return frame({
        title: t('name'),
        onNext: whenFilled(!named || !answers.consent, () => goTo(2)),
        children: (
          <>
            <NameFields
              first={firstName}
              last={lastName}
              onChange={patch}
              invalid={incomplete}
              lastHint={t('nameHelper', { name: named ? shortName(firstName, lastName) : '…' })}
            />
            {consent}
          </>
        ),
      })
    if (step === 2) {
      const toGrade = (joinCode: string) => {
        if (!answers.schoolId) return setProblem(message('errors.school_required'))
        patch({ joinCode })
        goTo(3, { joinCode })
      }
      return frame({
        title: t('school'),
        onNext: () => toGrade(answers.joinCode),
        secondary: skip(t('noCode'), () => toGrade('')),
        children: (
          <>
            {schoolPicker(t('school'))}
            <CodeField
              mask="school"
              label={t('schoolCode')}
              hint={t('schoolCodeHelper')}
              value={answers.joinCode}
              onValueChange={(joinCode) => patch({ joinCode })}
              data-testid="onb-school-code"
            />
          </>
        ),
      })
    }
    if (step === 3)
      return frame({
        title: t('grade'),
        onNext: () => {
          if (grade === undefined) return setProblem(t('gradeRequired'))
          const { consent: accepted, schoolId, joinCode } = answers
          complete({ consent: accepted, schoolId, joinCode, grade }, ({ verified: confirmed, already }) => {
            const left = already
              ? leftAfterSave(parseDraft(readDraft()), { grade: already.grade, verified: confirmed })
              : afterStep3(grade, Boolean(joinCode) && !confirmed)
            if (already) patch({ grade: already.grade })
            setVerified(confirmed)
            setCodeWrong(left?.codeWrong ?? false)
            setRemaining(left)
            writeDraft(left)
            open(left?.remaining[0] ?? LEAVE)
          })
        },
        children: <GradePicker value={grade} onChange={(value) => patch({ grade: value })} invalid={invalid} />,
      })
    if (step === 4)
      return frame({
        title: t('interests'),
        body: t('interestsHelper'),
        secondary: skip(t('skip'), () => {
          setInterests(undefined)
          setSkipped(true)
          finishStep(4)
        }),
        onNext: () =>
          run(async () => {
            const result = await saveInterests({ interests })
            if (!result.ok) return setProblem(message(result.error.key))
            setSkipped(false)
            finishStep(4)
          }),
        children: <InterestsPicker value={interests} onChange={setInterests} />,
      })
    if (step === 5)
      return frame({
        title: t('signature'),
        onNext: () => {
          setPseudonymError(undefined)
          run(async () => {
            const result = await saveSignature({ display: signature, pseudonym })
            if (result.ok) return finishStep(5)
            if (result.error.field !== 'pseudonym') return setProblem(message(result.error.key))
            setPseudonymError(message(result.error.key))
          })
        },
        children: (
          <SignaturePicker
            value={signature}
            onChange={setSignature}
            pseudonym={pseudonym}
            onPseudonym={(value) => {
              setPseudonym(value)
              setPseudonymError(undefined)
            }}
            pseudonymError={pseudonymError}
            name={shortName(firstName, lastName)}
            junior={(grade ?? 0) < 9}
          />
        ),
      })
    if (step === 6)
      return frame({
        title: t('privacy'),
        onNext: () => {
          if (committees === (saved?.committees ?? false) && !maybeVisible) return finishStep(6)
          setMaybeVisible(true) // stays when the reply is lost: the profile may be open by then
          run(async () => {
            const result = await setCommitteeVisibility({ visible: committees })
            setMaybeVisible(false)
            const closed = !committees && !result.ok && result.error.key === 'errors.only_verified_students'
            if (result.ok || closed) return finishStep(6)
            setCommittees(false)
            if (result.error.key === 'errors.guardian_consent_required') {
              setVisibilityNote(tVisibility('consentNeeded'))
              await requestGuardianConsent() // a repeat within a week is refused, and the school already knows
            } else if (result.error.key === 'errors.only_verified_students')
              setVisibilityNote(tVisibility('verifyFirst'))
            else setProblem(message(result.error.key))
          })
        },
        children: (
          <>
            <VisibilityPicker
              committees={committees}
              onChange={(value) => {
                setCommittees(value)
                setVisibilityNote(null)
                setProblem(null)
              }}
            />
            {visibilityNote && (
              <Notice tone="info" live="alert" data-testid="onb-visibility-note">
                {visibilityNote}
              </Notice>
            )}
          </>
        ),
      })

    const schoolName = saved?.schoolName ?? schools.find((s) => s.id === answers.schoolId)?.name ?? ''
    const rows: [string, string][] = [
      [t('summary.school'), schoolName],
      [t('summary.grade'), grade === undefined ? '' : tCommon('gradeLabel', { grade })],
      [t('summary.interests'), interests.map((key) => tCategories(key)).join(', ') || t('summary.none')],
      [t('summary.visibleTo'), tVisibility(committees ? 'committees' : 'schoolOnly')],
    ]
    return (
      <Moment settled={settled} data-testid="onb-done">
        <MomentLayout
          art="party"
          title={t('done', { name: firstName.trim() })}
          body={verified ? undefined : t(codeWrong ? 'codeNotMatched' : 'schoolWillConfirm')}
          primary={
            <>
              <div className="rounded-card bg-white px-5 py-2 text-left text-ink">
                {rows.map(([label, value]) => (
                  <ListRow key={label} variant="summary" label={label} value={value} />
                ))}
              </div>
              <Button variant="white" block onClick={() => router.replace(takeNext())} data-testid="onb-open-feed">
                {t('openFeed')}
              </Button>
            </>
          }
          secondary={props.offerTelegram && <TelegramLinkButton role="student" variant="ghost" tone="onViolet" />}
        />
      </Moment>
    )
  }

  if (role === 'teacher') {
    if (step === 1)
      return frame({
        title: t('teacher.name'),
        onNext: whenFilled(!named || !answers.consent, () => {
          // A corrected name corrects the proposed address too, but never one the teacher wrote
          const suggested = addressOf(firstName, answers.patronymic)
          const untouched = !answers.displayName.trim() || answers.displayName === answers.suggested
          const address = { suggested, ...(untouched && { displayName: suggested }) }
          patch(address)
          goTo(2, address)
        }),
        children: (
          <>
            <NameFields staff first={firstName} last={lastName} onChange={patch} invalid={incomplete} />
            <TextField
              size="xl"
              label={t('teacher.patronymic')}
              name="additional-name"
              autoComplete="additional-name"
              maxLength={60}
              value={answers.patronymic}
              onChange={(e) => patch({ patronymic: e.target.value })}
              data-testid="onb-patronymic"
            />
            {consent}
          </>
        ),
      })
    if (step === 2)
      return frame({
        title: t('teacher.address'),
        onNext: whenFilled(!answers.displayName.trim(), () => goTo(3)),
        children: (
          <TextField
            size="xl"
            label={t('teacher.addressLabel')}
            maxLength={60}
            value={answers.displayName}
            onChange={(e) => patch({ displayName: e.target.value })}
            error={incomplete && !answers.displayName.trim() ? t('teacher.addressRequired') : undefined}
            data-testid="onb-display-name"
          />
        ),
      })
    if (step === 3)
      return frame({
        title: t('teacher.school'),
        onNext: () => {
          if (!answers.schoolId) return setProblem(message('errors.school_required'))
          goTo(4)
        },
        children: schoolPicker(t('teacher.school')),
      })
    if (step === 4)
      return frame({
        title: t('teacher.subjects'),
        onNext: () => goTo(5),
        children: (
          <ChipGroup selection="multi" legend={t('teacher.subjects')}>
            {subjects.map((subject) => {
              const selected = answers.subjects.includes(subject)
              return (
                <Chip
                  key={subject}
                  label={tCommon(`subjects.${subject}`)}
                  selected={selected}
                  onClick={() =>
                    patch({
                      subjects: selected
                        ? answers.subjects.filter((s) => s !== subject)
                        : [...answers.subjects, subject],
                    })
                  }
                  data-testid={`onb-subject-${subject}`}
                />
              )
            })}
          </ChipGroup>
        ),
      })
    return frame({
      title: t('teacher.role'),
      onNext: () => {
        const { consent: accepted, patronymic, displayName, schoolId, subjects: taught } = answers
        complete({ consent: accepted, patronymic, displayName, schoolId, subjects: taught, deputy })
      },
      children: (
        <>
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">{t('teacher.role')}</legend>
            {(['teacher', 'school_admin'] as const).map((value) => (
              <OptionRow
                key={value}
                type="radio"
                name="staff-role"
                inputValue={value}
                label={tCommon(`role.${value}`)}
                checked={deputy === (value === 'school_admin')}
                onChange={() => setDeputy(value === 'school_admin')}
                data-testid={`onb-staff-${value}`}
              />
            ))}
          </fieldset>
          <p className="text-small text-muted">{t('teacher.deputyNote', { brand: brand.name })}</p>
        </>
      ),
    })
  }

  if (step === 1)
    return frame({
      title: t('committee.code'),
      primary: (
        <Button type="submit" block loading={checking} data-testid="onb-next">
          {t('next')}
        </Button>
      ),
      onNext: () => (institution ? goTo(2) : checkCode(answers.inviteCode, () => goTo(2))),
      children: (
        <>
          <CodeField
            mask="invite"
            label={t('committee.code')}
            value={answers.inviteCode}
            onValueChange={(inviteCode) => {
              patch({ inviteCode })
              setInstitution(null)
            }}
            onComplete={(code) => checkCode(code)}
            error={
              codeError && (
                // The check also runs by itself, with the focus still in the field: then only an alert is heard
                <span role="alert" data-testid="onb-problem">
                  {codeError}
                </span>
              )
            }
            data-testid="onb-invite-code"
          />
          {institution && (
            <Notice tone="info" data-testid="onb-institution">
              {t('committee.institution', { institution })}
            </Notice>
          )}
        </>
      ),
    })
  if (step === 2)
    return frame({
      title: t('teacher.name'),
      onNext: whenFilled(!named, () => goTo(3)),
      children: (
        <>
          <NameFields staff first={firstName} last={lastName} onChange={patch} invalid={incomplete} />
          <TextField
            size="xl"
            label={t('committee.position')}
            name="organization-title"
            autoComplete="organization-title"
            maxLength={120}
            value={answers.position}
            onChange={(e) => patch({ position: e.target.value })}
            data-testid="onb-position"
          />
        </>
      ),
    })
  if (step === 3)
    return (
      <Moment settled={settled} data-testid="onb-step-3">
        <MomentLayout
          header={
            <AppHeader
              variant="focused"
              tone="violet"
              title={t('role')}
              back={() => open(2)}
              progress={{ total, current: 3 }}
            />
          }
          art="search-speech"
          artSize={212}
          title={t('committee.factTitle')}
          primary={
            <>
              <ul className="flex flex-col gap-4 pb-6 text-left text-body">
                <li>{t('committee.fact1')}</li>
                <li>{t('committee.fact2')}</li>
                <li>{t('committee.fact3')}</li>
              </ul>
              <Button variant="white" block onClick={() => goTo(4)} data-testid="onb-next">
                {t('committee.gotIt')}
              </Button>
            </>
          }
        />
      </Moment>
    )
  return frame({
    title: t('committee.rulesTitle'),
    primary: (
      <Button type="submit" block loading={pending} data-testid="onb-next">
        {t('committee.start')}
      </Button>
    ),
    onNext: whenFilled(!rules || !answers.consent, () =>
      complete({ consent: true, inviteCode: answers.inviteCode, position: answers.position }),
    ),
    children: (
      <>
        <RequiredCheckbox
          label={t('committee.rules')}
          checked={rules}
          onChange={(e) => {
            setRules(e.target.checked)
            setProblem(null)
          }}
          error={incomplete && !rules ? t('committee.rulesRequired') : undefined}
          data-testid="onb-rules"
        />
        {consent}
      </>
    ),
  })
}
