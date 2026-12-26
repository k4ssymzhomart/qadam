'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { FocusedPage } from '@/components/shell/focused-page'
import { FocusedStep } from '@/components/shell/focused-step'
import { Button } from '@/components/ui/button'
import type { ArtName } from '@/config/art'
import { useSettled } from '@/features/onboarding/components/use-settled'
import { createTeamCall } from '@/features/teams/actions'
import { checkTeamCall, TEAM_NAME } from '@/features/teams/schemas'
import { cn } from '@/lib/cn'
import {
  BUILDER_PATH,
  BUILDER_STEPS,
  readPlace,
  stepNumber,
  type BuilderPlace,
  type BuilderStep,
} from '../builder-place'
import { askedFields } from '../draft-saver'
import type { FieldErrors } from '../field-errors'
import { checkStep } from '../schemas'
import { tidyLine } from '../text'
import type { WorkForm } from '../types'
import { isUsed, markUsed } from '../used-forms'
import { BuilderSkeleton } from './builder-skeleton'
import type { FileManagerHandle } from './file-manager'
import { SaveLine } from './save-line'
import { SubmitSheet } from './submit-sheet'
import { builderDepth, useBuilderSteps } from './use-builder-steps'
import { useHeldArt } from './use-held-art'
import { useRefreshBehind } from './use-refresh-behind'
import { errorList } from './use-work-errors'
import { useWorkForm, type Sent } from './use-work-form'
import {
  FIELD_ID,
  PrivacyFields,
  SubjectFields,
  TextFields,
  TypeField,
  type SubjectFieldsHandle,
  type WorkField,
} from './work-fields'
import { LeaveSheet, Mistakes, SurnameCheck, toField, toMistakes, WorkFilesField } from './work-form-parts'
import { MY_WORKS, WorkSent } from './work-sent'
import { WorkSummary } from './work-summary'
import { WorkTeamFields, type TeamDraft } from './work-team-fields'

const ART: Record<BuilderStep, ArtName> = {
  type: 'lightbulb',
  text: 'highlighter',
  subject: 'book',
  files: 'document',
  team: 'blocks',
  privacy: 'lock',
  check: 'envelope',
}
const STEP_OF: Record<WorkField, BuilderStep> = {
  type: 'type',
  title: 'text',
  description: 'text',
  subject: 'subject',
  tags: 'subject',
  files: 'files',
  link: 'files',
  reviewerId: 'privacy',
  noSurname: 'check',
}

type Beginning = { form: WorkForm; start: BuilderPlace; depth: number }

/**
 * /projects/new (docs/02 §7.10). It begins on the device: only there is the part of the address behind the `#`, and the text
 * that the server does not know. Then it keeps the work it has begun with, although `submitWork` renders this page again.
 */
export function WorkBuilder({ form }: { form: WorkForm }) {
  const router = useRouter()
  const [begun, setBegun] = useState<Beginning>()
  /** What was sent here before «Опубликовать ещё» */
  const [done, setDone] = useState<string>()
  const asked = useRef<{ draft: string; form: WorkForm; depth: number }>(undefined)

  useEffect(() => {
    if (begun) return markUsed(begun.form)
    const { draft, ...start } = readPlace(window.location.hash)
    const { id } = form.values
    // Asked for once: a draft that was deleted does not come
    if (draft && draft !== id && (!asked.current || asked.current.form === form)) {
      asked.current = { draft, form, depth: builderDepth() }
      router.replace(`${BUILDER_PATH}?${new URLSearchParams({ draft })}${window.location.hash}`)
    } else if (done && (id === done || form.hackathon)) router.replace(BUILDER_PATH)
    else if (id && isUsed(form)) router.refresh()
    else if (form.status && form.status !== 'draft') router.replace(`/projects/${id}`)
    else setBegun({ form, start, depth: asked.current?.depth ?? builderDepth() })
  }, [begun, done, form, router])

  if (!begun) return <BuilderSkeleton />
  return (
    <Builder
      {...begun}
      again={done !== undefined}
      onAnother={(sent) => {
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
        asked.current = undefined
        setDone(sent)
        setBegun(undefined)
      }}
    />
  )
}

type BuilderProps = Beginning & {
  /** The second work in a row: the button that has led here is gone */
  again: boolean
  onAnother: (sent: string) => void
}

function Builder({ form, start, depth, again, onAnother }: BuilderProps) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const router = useRouter()
  const manager = useRef<FileManagerHandle>(null)
  const subject = useRef<SubjectFieldsHandle>(null)
  const work = useWorkForm(form, { files: manager, subject })
  const { draft, saver, files, busy, pending, fields, show } = work
  const { id, values } = draft
  const [team, setTeam] = useState(form.team)
  const [call, setCall] = useState<TeamDraft>({ on: false, name: '', about: '', roles: [] })
  const [teamErrors, setTeamErrors] = useState<FieldErrors>({})
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<Sent>()

  const { place, ...steps } = useBuilderSteps({
    start,
    depth,
    id,
    draft: saver.getSnapshot,
    onMove: () => (sent ? router.replace(MY_WORKS) : saver.now()),
  })
  useRefreshBehind(id !== null)
  const { step } = place
  const settled = useSettled(stepNumber(step))
  useHeldArt(ART[BUILDER_STEPS[stepNumber(step)] ?? step]) // of the next step
  const last = step === 'check'
  const anonymous = values.authorDisplay === 'anonymous'
  const exit = id ? MY_WORKS : form.hackathon ? `/hackathons/${form.hackathon.id}` : '/projects'

  // Where the focus goes once the next step, or the list of mistakes, is on the page
  const next = useRef<() => void>(undefined)
  useEffect(() => {
    next.current?.()
    next.current = undefined
  })
  const page = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!again) return
    window.scrollTo(0, 0)
    page.current?.querySelector('h1')?.focus({ preventScroll: true })
  }, [again])
  const goToField = (field: WorkField) => {
    const target = STEP_OF[field]
    if (target === step) return toField(field)
    next.current = () => toField(field)
    steps.go(target, last ? step : null)
  }

  // Sent from another tab or by the team meanwhile, or deleted: its page shows what has become of it. The device keeps the
  // text, and the editor finds it there once the work can be changed again.
  const shut = id !== null && draft.refusal?.key === 'errors.forbidden'
  const close = useEffectEvent(() => void steps.leave(`/projects/${id}`))
  useEffect(() => {
    if (shut) close()
  }, [shut])

  const saveAndLeave = () =>
    work.saveAndLeave(t('builder.saved'), {
      leave: () => void steps.leave(MY_WORKS),
      onWrong: (wrong) => goToField(topmost(wrong)),
    })

  // Steps ------------------------------------------------------------------------------------------------------------

  const beginning = !id && draft.save === 'saving'
  const goOn = async () => {
    if (pending || beginning) return
    const now = { ...values, files }
    switch (step) {
      case 'type':
        if (show(values.type ? {} : { type: { key: 'projects.builder.errType' } })) return
        break
      case 'text': {
        const wrong = { ...checkStep('text', now), ...askedFields(draft.asked) }
        // A title is enough for a draft, so a short description loses nothing
        if (show(wrong)) return void (wrong.title ? null : saver.flush())
        if (!id && !(await saver.flush())) return // the line above the button says why
        break
      }
      case 'subject': {
        const { values, wrong } = work.take()
        if (wrong.tags) return
        const missing = checkStep('subject', { ...now, tags: values.tags })
        if (form.hackathon) delete missing.subject
        if (show(missing)) return
        break
      }
      case 'files': {
        const { values, wrong } = work.take()
        if (wrong.link) return void show({}) // its field says it; what an earlier attempt has found may be mended
        const missing = checkStep('files', { ...now, links: values.links })
        if (form.withOthers) delete missing.files // as in `work.check`
        if (!busy && show(missing)) return
        break
      }
      case 'team':
        if (call.on && !team && !anonymous) return openTeam()
        break
      case 'check':
        return ask()
    }
    if (id) void saver.flush()
    steps.next()
  }

  const openTeam = () => {
    const { name, about, roles } = call
    const wrong = checkTeamCall({ name, about, roles })
    setTeamErrors(wrong)
    if (Object.keys(wrong).length > 0) return
    return work.act(
      async () => {
        // It looks at the signature that is saved
        const workId = await saver.flush()
        if (!workId) return { ok: false, error: work.unsaved() }
        return createTeamCall({ name, about, roles, workId, context: 'work', stay: true })
      },
      {
        onOk: ({ id }) => {
          setTeam({ id, name: tidyLine(name) })
          steps.next()
        },
        onError: ({ key, values, field = '' }) => {
          const shown = /^(name|about|roles)\b/.test(field)
          if (shown) setTeamErrors({ [field]: { key, values } })
          return shown
        },
      },
    )
  }

  const ask = () => {
    if (busy) return work.uploading()
    if (show(work.check())) next.current = toMistakes
    else setSending(true)
  }
  const send = () =>
    work.send({
      onOk: (answer) => {
        setSent(answer)
        void steps.collapse()
      },
      onError: (error) => {
        setSending(false)
        if (error.key === 'errors.invalid_transition') void steps.leave(`/projects/${id}`)
        return work.onError(error)
      },
    })

  if (sent) return <WorkSent first={sent.firstSubmit} onAnother={() => onAnother(id!)} />

  const title: Record<BuilderStep, string> = {
    type: t('builder.steps.type'),
    text: t('builder.steps.text'),
    subject: t('builder.steps.subject'),
    files: t('builder.steps.files'),
    team: t('builder.steps.team'),
    privacy: t('builder.steps.privacy'),
    check: t('builder.steps.check'),
  }
  const mistakes = errorList(work.errors)
  const reviewer = work.reviewer?.name ?? null
  return (
    <FocusedPage>
      <div ref={page} {...work.page}>
        <FocusedStep
          step={step}
          art={ART[step]}
          flow={t('new')}
          close={() => (work.open ? work.ask(true) : void steps.leave(exit))}
          progress={{ total: BUILDER_STEPS.length, current: stepNumber(step) }}
          title={title[step]}
          wide={step === 'files'}
          onSubmit={() => void goOn()}
          note={id || draft.save !== 'idle' ? <SaveLine draft={draft} saved={t('builder.saved')} /> : undefined}
          primary={
            <Button
              type="submit"
              block
              loading={beginning || (pending && !sending)}
              disabled={work.leaving}
              className={cn(!settled && 'pointer-events-none')}
              data-testid={last ? 'builder-submit' : 'builder-next'}
            >
              {last ? t('submit') : t('builder.next')}
            </Button>
          }
          secondary={
            last ? (
              <Button
                variant="ghost"
                block
                loading={work.leaving && !work.asking}
                disabled={pending}
                className={cn(!settled && 'pointer-events-none')}
                onClick={() => void saveAndLeave()}
                data-testid="builder-save-draft"
              >
                {t('saveDraft')}
              </Button>
            ) : (
              step !== 'type' && (
                <Button
                  variant="ghost"
                  block
                  disabled={pending}
                  className={cn(!settled && 'pointer-events-none')}
                  onClick={steps.back}
                  data-testid="builder-back"
                >
                  {tUi('back')}
                </Button>
              )
            )
          }
          data-testid="work-builder"
        >
          {step === 'type' && <TypeField {...fields} hackathon={form.hackathon} />}
          {step === 'text' && <TextFields {...fields} {...work.texts} />}
          {step === 'subject' && <SubjectFields ref={subject} {...fields} optional={form.hackathon !== null} />}
          {step === 'team' && (
            <WorkTeamFields
              team={team}
              anonymous={anonymous}
              toSignature={
                <Button
                  variant="soft"
                  size="sm"
                  aria-label={`${t('builder.change')}: ${t('signature')}`}
                  onClick={() => steps.go('privacy', 'team')}
                >
                  {t('builder.change')}
                </Button>
              }
              value={call}
              onChange={(changed) =>
                setCall({ ...call, ...changed, ...(changed.on && !call.name && { name: teamName(values.title) }) })
              }
              errors={teamErrors}
              onErrors={setTeamErrors}
            />
          )}
          {step === 'privacy' && (
            <PrivacyFields
              {...fields}
              signature={form.signature}
              hasTeam={team !== null}
              reviewers={form.reviewers}
              reviewer={work.reviewer?.id ?? null}
              onReviewer={work.setReviewer}
            />
          )}
          {last && (
            <>
              <Mistakes list={mistakes} onField={goToField} />
              <WorkSummary
                values={values}
                files={files}
                uploading={busy}
                team={team?.name ?? null}
                signature={form.signature}
                reviewer={reviewer}
                onChange={(one) => steps.go(one, 'check')}
              />
              <SurnameCheck work={work} />
            </>
          )}
          {/* On every step, for what is still being uploaded */}
          {id && (
            <div hidden={step !== 'files'}>
              <WorkFilesField ref={manager} id={id} form={form} work={work} />
            </div>
          )}
        </FocusedStep>
      </div>

      <SubmitSheet
        open={sending}
        onClose={() => setSending(false)}
        onAfterClose={() => mistakes.length > 0 && toMistakes()}
        reviewer={reviewer}
        again={false}
        pending={pending}
        onConfirm={() => void send()}
      />
      <LeaveSheet work={work} title={t('saveDraftQ')} onSave={saveAndLeave} onLeave={() => void steps.leave(exit)} />
    </FocusedPage>
  )
}

/** The title as far as it fits, without half a word at the end */
const teamName = (title: string) => {
  const line = tidyLine(title)
  if (line.length <= TEAM_NAME.max) return line
  const words = line.slice(0, TEAM_NAME.max + 1).replace(/\s+\S*$/, '')
  return words.slice(0, TEAM_NAME.max)
}
const topmost = (wrong: FieldErrors) => (Object.keys(FIELD_ID) as WorkField[]).find((field) => wrong[field])!
