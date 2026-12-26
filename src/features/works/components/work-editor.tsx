'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { FocusedPage } from '@/components/shell/focused-page'
import { FocusedStep } from '@/components/shell/focused-step'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { SectionHeader } from '@/components/ui/section-header'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { useToast } from '@/components/ui/toast'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { useAct } from '@/lib/use-act'
import { useLeaveGuard } from '@/lib/use-leave-guard'
import { useSheet } from '@/lib/use-sheet'
import { withdrawWork } from '../actions'
import { BUILDER_PATH } from '../builder-place'
import type { WorkForm } from '../types'
import { isUsed, markUsed } from '../used-forms'
import { EditorSkeleton } from './builder-skeleton'
import { FeedbackCard } from './feedback-card'
import type { FileManagerHandle } from './file-manager'
import { SaveLine } from './save-line'
import { SubmitSheet } from './submit-sheet'
import { useRefreshBehind } from './use-refresh-behind'
import { errorList } from './use-work-errors'
import { useWorkForm, type Sent } from './use-work-form'
import { WorkAttachments } from './work-attachments'
import { PrivacyFields, SubjectFields, TextFields, type SubjectFieldsHandle } from './work-fields'
import { LeaveSheet, Mistakes, SurnameCheck, toField, toMistakes, WorkFilesField } from './work-form-parts'
import { WorkPrivacy } from './work-privacy'
import { WorkSent } from './work-sent'
import { WorkSummary } from './work-summary'
import { CallTeam } from './work-team'

const never = () => () => {}

/**
 * /projects/[id]/edit (docs/02 §7.10): the questions of the builder on one page while the work is a draft or was returned.
 * After that only who sees it can change. Whoever is writing keeps the work they have begun with, although `submitWork`
 * renders this page again; when somebody else has sent it meanwhile, the page closes, and the device keeps the text.
 */
export function WorkEditor({ form }: { form: WorkForm }) {
  const t = useTranslations('projects')
  const router = useRouter()
  const [, act] = useAct()
  /** Only there is the text that the server does not know yet (`useWorkDraft`). */
  const onDevice = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  const [editing, setEditing] = useState<WorkForm>()
  /** The new status is my own doing */
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<Sent>()
  const withdrawal = useSheet<true>()
  useRefreshBehind()
  const locked = form.status === 'submitted' || form.status === 'reviewed'

  if (editing && locked && !sending) setEditing(undefined)
  if (!editing && !locked && onDevice && !isUsed(form)) setEditing(form)
  useEffect(() => {
    if (editing) markUsed(editing)
    else if (!locked && isUsed(form)) router.refresh()
  }, [editing, locked, form, router])

  // An answer that changes the page takes the pressed button away: the keyboard goes on from the title
  const view = sent ? 'sent' : editing ? 'editing' : locked ? form.status : 'loading'
  const shown = useRef(view)
  const root = useRef<HTMLDivElement>(null)
  const asking = withdrawal.value !== null
  useEffect(() => {
    if (view === shown.current || view === 'loading' || asking) return
    const began = shown.current === 'loading'
    shown.current = view
    if (began || view === 'sent') return
    window.scrollTo(0, 0)
    root.current?.querySelector('h1')?.focus({ preventScroll: true })
  }, [view, asking])

  return (
    <div ref={root} className="contents">
      {sent ? (
        <WorkSent first={sent.firstSubmit} onAnother={() => router.replace(BUILDER_PATH)} />
      ) : editing ? (
        <EditWork form={editing} onSending={setSending} onSent={setSent} />
      ) : locked ? (
        <LockedWork form={form} onWithdraw={() => withdrawal.show(true)} />
      ) : (
        <EditorSkeleton />
      )}
      {/* Outside the states: the answer changes the page while the sheet is still closing */}
      {withdrawal.value && (
        <ConfirmSheet
          {...withdrawal.sheet}
          art="envelope"
          title={t('withdrawTitle')}
          body={t('withdrawBody')}
          confirmLabel={t('withdraw')}
          onConfirm={() =>
            act(() => withdrawWork({ workId: form.values.id }), {
              done: t('withdrawn'),
              onOk: withdrawal.close,
              onError: withdrawal.close,
            })
          }
          data-testid="work-withdraw-sheet"
        />
      )}
    </div>
  )
}

function EditWork({
  form,
  onSending,
  onSent,
}: {
  form: WorkForm
  /** Before the request, and again with false when it was refused */
  onSending: (sending: boolean) => void
  onSent: (sent: Sent) => void
}) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const tHackathons = useTranslations('hackathons')
  const router = useRouter()
  const toast = useToast()
  const manager = useRef<FileManagerHandle>(null)
  const subject = useRef<SubjectFieldsHandle>(null)
  const work = useWorkForm(form, { files: manager, subject })
  const { draft, busy, pending, fields } = work
  const { team, hackathon, handInAt } = form
  const id = form.values.id!
  const again = form.status === 'needs_revision'
  const [confirming, setConfirming] = useState(false)
  const [gone, setGone] = useState(false)
  const release = useLeaveGuard({ dirty: work.open && !gone, asking: work.asking, onBack: () => work.ask(true) })
  const leave = async (href = `/projects/${id}`) => {
    setGone(true)
    await release()
    // Or «back» from there would lead to it once more
    if (isBehind(href)) router.back()
    else router.replace(href)
  }

  // Somebody of the team has sent the work meanwhile, or it is gone: the page shows what has become of it
  const shut = draft.refusal?.key === 'errors.forbidden'
  useEffect(() => {
    if (shut) router.refresh()
  }, [shut, router])

  // The list is on the page only after the next render
  const next = useRef<() => void>(undefined)
  useEffect(() => {
    next.current?.()
    next.current = undefined
  })
  const toList = () => void (next.current = toMistakes)

  const saved = again ? tUi('saved') : t('builder.saved')
  const save = (href?: string) => {
    work.retry()
    return work.saveAndLeave(saved, { leave: () => void leave(href), onWrong: toList })
  }
  const ask = () => {
    if (busy) return work.uploading()
    work.retry()
    if (work.show(work.check())) toList()
    else setConfirming(true)
  }
  const send = () => {
    onSending(true)
    return work.send({
      onOk: (sent) => {
        if (again) {
          setConfirming(false) // first: what is said in an open sheet goes with it
          toast.show({ message: t('sent.title') })
          return leave()
        }
        void release()
        onSent(sent)
      },
      onError: (error) => {
        onSending(false)
        setConfirming(false)
        return work.onError(error)
      },
    })
  }

  const mistakes = errorList(work.refused)
  return (
    <FocusedPage>
      <div {...work.page}>
        <FocusedStep
          step="edit"
          art="highlighter"
          flow={t('editTitle')}
          close={() => (work.open ? work.ask(true) : void leave())}
          title={t('editTitle')}
          wide
          note={<SaveLine draft={draft} saved={saved} />}
          primary={
            handInAt && !again ? (
              <Button
                block
                disabled={work.leaving || gone}
                onClick={() => void save(`/hackathons/${handInAt}`)}
                data-testid="work-hand-in"
              >
                {tHackathons('upload')}
              </Button>
            ) : (
              <Button
                block
                loading={pending && !confirming}
                disabled={work.leaving || gone}
                onClick={ask}
                data-testid="builder-submit"
              >
                {again ? t('submitAgain') : t('submit')}
              </Button>
            )
          }
          secondary={
            <Button
              variant="soft"
              block
              loading={work.leaving && !work.asking}
              disabled={pending || gone}
              onClick={() => void save()}
              data-testid="builder-save"
            >
              {t('save')}
            </Button>
          }
          data-testid="work-editor"
        >
          <WorkState form={form} />
          {hackathon && (
            <Notice tone="info" data-testid="builder-hackathon">
              {t('forHackathon', { title: hackathon.title })}
            </Notice>
          )}
          {form.feedback && <FeedbackCard feedback={form.feedback} />}
          <Mistakes list={mistakes} onField={toField} />

          <Part title={t('builder.steps.text')}>
            <TextFields {...fields} {...work.texts} />
          </Part>
          <Part title={t('builder.steps.subject')}>
            <SubjectFields ref={subject} {...fields} optional={hackathon !== null} />
          </Part>
          <Part title={t('builder.steps.files')}>
            <WorkFilesField ref={manager} id={id} form={form} work={work} />
          </Part>
          <Part title={t('team')}>
            {team ? (
              <div>
                <ListRow label={team.name} trailing="none" data-testid="work-team" data-id={team.id} />
              </div>
            ) : (
              // Opening the call leads to the page of the team, which would cancel what is still being uploaded
              <div
                onClickCapture={(event) => {
                  if (!busy) return
                  event.stopPropagation()
                  work.uploading()
                }}
              >
                <CallTeam workId={id} anonymous={fields.values.authorDisplay === 'anonymous'} />
              </div>
            )}
          </Part>
          <Part title={t('builder.steps.privacy')}>
            <PrivacyFields
              {...fields}
              signature={form.signature}
              hasTeam={team !== null}
              reviewers={form.reviewers}
              reviewer={work.reviewer?.id ?? null}
              onReviewer={work.setReviewer}
            />
            <SurnameCheck work={work} />
          </Part>
        </FocusedStep>
      </div>

      <SubmitSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        onAfterClose={() => mistakes.length > 0 && toMistakes()}
        reviewer={work.reviewer?.name ?? null}
        again={again}
        pending={pending || gone}
        onConfirm={() => void send()}
      />
      <LeaveSheet
        work={work}
        title={again ? t('builder.saveChangesQ') : t('saveDraftQ')}
        onSave={() => save()}
        onLeave={() => void leave()}
      />
    </FocusedPage>
  )
}

/** With a teacher, or accepted: to read, and to change who sees it (P4-S4). */
function LockedWork({ form, onWithdraw }: { form: WorkForm; onWithdraw: (event: MouseEvent<HTMLElement>) => void }) {
  const t = useTranslations('projects')
  const { values, files, team, signature, young, author, reviewers, final } = form
  const id = values.id!
  const status = form.status!
  const submitted = status === 'submitted'
  const reviewer = reviewers.find((one) => one.id === values.reviewerId)?.name ?? null
  return (
    <FocusedPage>
      <FocusedStep
        step={status}
        art={submitted ? 'hourglass' : 'lock'}
        flow={t('editTitle')}
        close={`/projects/${id}`}
        title={t('editTitle')}
        wide
        primary={
          submitted &&
          !final && (
            <Button variant="ghost" block onClick={onWithdraw} data-testid="work-withdraw">
              {t('withdraw')}
            </Button>
          )
        }
        data-testid="work-editor"
      >
        <WorkState form={form} />
        <Notice tone="info" data-testid="work-locked">
          {final ? t('lockedFinal') : submitted ? t('lockedSubmitted') : t('lockedReviewed')}
        </Notice>
        <WorkPrivacy
          work={{ id, status, visibility: values.visibility, authorDisplay: values.authorDisplay, author }}
          signature={signature}
          young={young}
          hasTeam={team !== null}
          hasFiles={files.length > 0}
        />
        <WorkSummary
          values={values}
          files={files.length}
          team={team?.name ?? null}
          signature={signature}
          reviewer={reviewer}
          only={submitted && !final ? ['text', 'subject', 'team', 'reviewer'] : ['text', 'subject', 'team']}
        />
        {files.length + values.links.length > 0 && (
          <Part title={t('builder.steps.files')}>
            <WorkAttachments work={{ id, title: values.title, files, links: values.links }} />
          </Part>
        )}
      </FocusedStep>
      <RefreshOnReturn />
    </FocusedPage>
  )
}

/** Where the work stands and what it is */
function WorkState({ form: { status, round, values } }: { form: WorkForm }) {
  const t = useTranslations('projects')
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status && (
        <StatusPill
          kind="work_status"
          status={status}
          size="md"
          label={t(`status.${status}`)}
          data-testid="work-status"
        />
      )}
      {round > 1 && <Tag tone="quiet" label={t('round', { n: round })} data-testid="work-round" />}
      {values.type && <Tag label={t(`type.${values.type}`)} />}
    </div>
  )
}

type WithNavigation = Window & {
  navigation?: { currentEntry: { index: number } | null; entries: () => { url: string | null }[] }
}
/** Whether the page before this one is that one. An older browser cannot tell. */
function isBehind(href: string): boolean {
  const { navigation } = window as WithNavigation
  const url = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url
  return !!url && new URL(url).pathname === href
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <SectionHeader title={title} className="mt-4 mb-0" />
      {children}
    </section>
  )
}
