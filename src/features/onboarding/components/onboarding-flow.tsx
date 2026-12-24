'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedStep } from '@/components/shell/focused-step'
import { MomentLayout } from '@/components/shell/moment-layout'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { useMessage } from '@/i18n/use-message'
import { selfServiceRoles, type SelfServiceRole } from '@/lib/auth/routes'
import { useRun } from '@/lib/use-run'
import { checkInvite, completeOnboarding, saveInterests } from '../actions'
import {
  afterStep3,
  completeStep,
  firstUnanswered,
  parseDraft,
  readDraft,
  writeDraft,
  type RemainingDraft,
} from '../draft'
import { durationBucket, shortName } from '../format'
import {
  ConsentField,
  GradePicker,
  InterestsPicker,
  NameFields,
  PROBLEM_ID,
  SchoolPicker,
  SignaturePicker,
  VisibilityPicker,
  type Signature,
} from './steps'
import type { School } from './types'

type OnboardingFlowProps = {
  roleHint?: SelfServiceRole
  schools: School[]
  prefill: { firstName: string; lastName: string; pseudonym: string }
  /** An onboarded student who still has optional questions on this device. */
  saved: { grade: number; schoolName: string; verified: boolean } | null
  terms: ReactNode
  privacy: ReactNode
}

const LEAVE = -1
const FINISH = 7
const ART: Record<SelfServiceRole, ArtName[]> = {
  student: ['nametag', 'gradcap', 'stairs', 'compass', 'wand', 'lock'],
  teacher: ['nametag', 'envelope', 'gradcap', 'book', 'clipboard'],
  committee: ['lock', 'nametag', 'search-speech', 'scales'],
}

const noChanges = () => () => {}

const trackCompleted = (openedAt: number, skipped: number) =>
  void trackClientEvent(
    'onboarding_completed',
    { variant: 'full', skipped_steps: skipped, duration_bucket: durationBucket(Date.now() - openedAt) },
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

/** Reads the device once, when the flow opens. */
function initialState({ roleHint, schools, prefill, saved }: OnboardingFlowProps) {
  const draft = parseDraft(readDraft())
  const after = draft && 'phase' in draft ? draft : null
  const own = draft && !('phase' in draft) && (!roleHint || draft.role === roleHint) ? draft : null
  const role = saved ? 'student' : (roleHint ?? own?.role ?? null)
  const step = saved ? (after?.remaining[0] ?? LEAVE) : own ? Math.min(own.step, firstUnanswered(own)) : role ? 1 : 0
  return {
    role,
    step,
    remaining: saved ? after : null,
    picked: role ?? readSegment(),
    answers: {
      firstName: own?.firstName ?? prefill.firstName,
      lastName: own?.lastName ?? prefill.lastName,
      patronymic: own?.patronymic ?? '',
      displayName: own?.displayName ?? '',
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

/** Full-violet screens have their own layout: focus moves to them as `FocusedStep` moves it to its heading. */
function Moment({ children, ...rest }: { children: ReactNode; 'data-testid': string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div ref={ref} tabIndex={-1} className="focus:outline-hidden" {...rest}>
      {children}
    </div>
  )
}

function Flow(props: OnboardingFlowProps) {
  const { schools, prefill, saved, terms, privacy } = props
  const t = useTranslations('onboarding')
  const tCommon = useTranslations('common')
  const tCategories = useTranslations('categories')
  const tPrivacy = useTranslations('privacy')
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
  const [problem, setProblem] = useState<string | null>(null)
  const patch = (p: Partial<Answers>) => {
    setAnswers((a) => ({ ...a, ...p }))
    setProblem(null)
  }

  const [remaining, setRemaining] = useState<RemainingDraft | null>(initial.remaining)
  const [verified, setVerified] = useState(saved?.verified ?? false)
  const [skipped, setSkipped] = useState(0)
  const [interests, setInterests] = useState<Category[]>([])
  const [signature, setSignature] = useState<Signature>('pseudonym')
  const [pseudonym, setPseudonym] = useState(prefill.pseudonym)
  const [pseudonymError, setPseudonymError] = useState<string>()
  const [committees, setCommittees] = useState(false)
  const [visibilityNote, setVisibilityNote] = useState<string | null>(null)
  const [deputy, setDeputy] = useState(false)
  const [institution, setInstitution] = useState<string | null>(null)
  const [rules, setRules] = useState(false)

  useEffect(() => {
    if (initial.step === LEAVE) router.replace(takeNext())
  }, [initial, router])

  const { firstName, lastName, grade } = answers
  const named = Boolean(firstName.trim() && lastName.trim())

  const open = (to: number) => {
    setProblem(null)
    setStep(to)
  }
  /** Saves the answers so far and opens the next question. */
  const goTo = (to: number, extra: Partial<Answers> = {}) => {
    if (!role) return
    writeDraft({ v: 1, role, step: to, ...answers, ...extra })
    open(to)
  }

  const checkCode = (code: string, onValid?: () => void) => {
    const parsed = InviteCode.safeParse(code)
    if (!parsed.success) return setProblem(t('committee.codeInvalid', { brand: brand.name }))
    runCheck(async () => {
      const result = await checkInvite({ code: parsed.data })
      if (!result.ok)
        return setProblem(
          result.error.key === 'errors.invite_invalid'
            ? t('committee.codeInvalid', { brand: brand.name })
            : message(result.error.key),
        )
      setInstitution(result.data.institution)
      onValid?.()
    })
  }
  // The code typed on /signup is checked as soon as its step opens.
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || role !== 'committee' || step !== 1 || !answers.inviteCode) return
    prefilled.current = true
    checkCode(answers.inviteCode)
  })

  const complete = (input: object, onSaved?: (data: { verified: boolean }) => void) =>
    run(
      async () => {
        const result = await completeOnboarding({ role, firstName, lastName, ...input, ...readSignupHint() })
        if (!result.ok) return setProblem(message(result.error.key))
        onSaved?.(result.data)
      },
      {
        onRedirect: () => {
          writeDraft(null)
          clearInvite()
        },
      },
    )

  /** Steps 4–6: each saves on its own and leaves the list; the last one ends the flow. */
  const finishStep = (done: number, skip = false) => {
    if (!remaining) return
    const left = completeStep(remaining, done)
    const skips = skipped + (skip ? 1 : 0)
    setSkipped(skips)
    setRemaining(left)
    writeDraft(left)
    if (left) return open(left.remaining[0]!)
    open(FINISH)
    trackCompleted(openedAt, skips)
  }

  const total = role === 'student' ? (grade !== undefined && grade < 9 ? 5 : 6) : role === 'teacher' ? 5 : 4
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
  const frame = (p: {
    title: string
    body?: ReactNode
    children: ReactNode
    onNext: () => void
    primary?: ReactNode
    secondary?: ReactNode
    back?: () => void
  }) => (
    <FocusedStep
      step={`${role}-${step}`}
      art={role ? ART[role][step - 1]! : 'nametag'}
      flow={t('role')}
      back={p.back ?? (role && step >= 1 && !remaining ? () => open(step - 1) : false)}
      progress={role && step ? { total, current: step } : undefined}
      title={p.title}
      body={p.body}
      onSubmit={p.onNext}
      primary={p.primary ?? next}
      secondary={p.secondary}
      data-testid={`onb-step-${step}`}
    >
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
  const namesOrProblem = (needsConsent: boolean) => {
    if (!named) return message('errors.name_required')
    return needsConsent && !answers.consent ? message('errors.terms_required') : null
  }
  const consent = (
    <ConsentField
      checked={answers.consent}
      onChange={(value) => patch({ consent: value })}
      invalid={invalid && !answers.consent}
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
        onNext: () => {
          const missing = namesOrProblem(true)
          if (missing) return setProblem(missing)
          goTo(2)
        },
        children: (
          <>
            <NameFields
              first={firstName}
              last={lastName}
              onChange={patch}
              invalid={invalid}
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
          if (grade === undefined) return setProblem(message('errors.grade_required'))
          setProblem(null)
          complete(
            { consent: answers.consent, schoolId: answers.schoolId, joinCode: answers.joinCode, grade },
            (data) => {
              const left = afterStep3(grade)
              setVerified(data.verified)
              setRemaining(left)
              writeDraft(left)
              open(4)
            },
          )
        },
        children: <GradePicker value={grade} onChange={(value) => patch({ grade: value })} invalid={invalid} />,
      })
    if (step === 4)
      return frame({
        title: t('interests'),
        body: t('interestsHelper'),
        secondary: skip(t('skip'), () => finishStep(4, true)),
        onNext: () =>
          run(async () => {
            const result = await saveInterests({ interests })
            if (!result.ok) return setProblem(message(result.error.key))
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
            setPseudonymError(
              result.error.key === 'errors.invalid_input' ? tPrivacy('pseudonymRules') : message(result.error.key),
            )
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
          if (!committees) return finishStep(6)
          run(async () => {
            const result = await setCommitteeVisibility({ visible: true })
            if (result.ok) return finishStep(6)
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

    const schoolName = schools.find((s) => s.id === answers.schoolId)?.name ?? saved?.schoolName ?? ''
    const rows: [string, string][] = [
      [t('summary.school'), schoolName],
      [t('summary.grade'), grade === undefined ? '' : tCommon('gradeLabel', { grade })],
      [t('summary.interests'), interests.map((key) => tCategories(key)).join(', ') || t('summary.none')],
      [t('summary.visibleTo'), tVisibility(committees ? 'committees' : 'schoolOnly')],
    ]
    return (
      <Moment data-testid="onb-done">
        <MomentLayout
          art="party"
          title={t('done', { name: firstName.trim() })}
          body={verified ? undefined : t(answers.joinCode ? 'codeNotMatched' : 'schoolWillConfirm')}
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
        />
      </Moment>
    )
  }

  if (role === 'teacher') {
    if (step === 1)
      return frame({
        title: t('teacher.name'),
        onNext: () => {
          const missing = namesOrProblem(true)
          if (missing) return setProblem(missing)
          const displayName =
            answers.displayName || [firstName.trim(), answers.patronymic.trim()].filter(Boolean).join(' ')
          patch({ displayName })
          goTo(2, { displayName })
        },
        children: (
          <>
            <NameFields staff first={firstName} last={lastName} onChange={patch} invalid={invalid} />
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
        onNext: () => {
          if (!answers.displayName.trim()) return setProblem(message('errors.invalid_input'))
          goTo(3)
        },
        children: (
          <TextField
            size="xl"
            label={t('teacher.addressLabel')}
            maxLength={60}
            value={answers.displayName}
            onChange={(e) => patch({ displayName: e.target.value })}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? PROBLEM_ID : undefined}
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
        setProblem(null)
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
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? PROBLEM_ID : undefined}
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
      onNext: () => {
        const missing = namesOrProblem(false)
        if (missing) return setProblem(missing)
        goTo(3)
      },
      children: (
        <>
          <NameFields staff first={firstName} last={lastName} onChange={patch} invalid={invalid} />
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
      <Moment data-testid="onb-step-3">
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
    onNext: () => {
      if (!rules || !answers.consent) return setProblem(message('errors.terms_required'))
      setProblem(null)
      complete({ consent: true, inviteCode: answers.inviteCode, position: answers.position })
    },
    children: (
      <>
        <Checkbox
          label={t('committee.rules')}
          checked={rules}
          onChange={(e) => {
            setRules(e.target.checked)
            setProblem(null)
          }}
          aria-invalid={(invalid && !rules) || undefined}
          aria-describedby={invalid ? PROBLEM_ID : undefined}
          data-testid="onb-rules"
        />
        {consent}
      </>
    ),
  })
}
