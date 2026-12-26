'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { CelebrationScreen } from '@/components/ui/celebration-screen'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Sheet } from '@/components/ui/sheet'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { useToast } from '@/components/ui/toast'
import { REVIEW_TURNAROUND_FALLBACK_DAYS } from '@/config/limits'
import { useMessage } from '@/i18n/use-message'
import { useAct } from '@/lib/use-act'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { submitWork, withdrawWork } from '../actions'
import type { DraftCheck } from '../draft-check'
import { surnameError } from '../schemas'
import { primaryActionForWork } from '../status'
import type { WorkStatus } from '../types'
import { SubmitSheet } from './submit-sheet'
import { SurnameBox } from './surname-box'
import { useReviewer } from './use-reviewer'
import { useShareWork, type SharedWork } from './use-share-work'
import { ReviewerField } from './work-fields'

type WorkActionsProps = {
  work: SharedWork & {
    id: string
    status: WorkStatus
    defended: boolean
    round: number
    /** Handed in to a hackathon (G5) */
    final: boolean
    hidden: boolean
    hasCertificate: boolean
    /** The hackathon that takes this draft of a team now: its lead hands it in there */
    handInAt: string | null
  }
  /** null when there is nothing to send */
  draft: DraftCheck | null
  /** What the school and the teacher have said, between the status and the button */
  children?: ReactNode
}

/**
 * What the author and the team can do with a work: one ink action by status (P4-S6). The sheets stand outside the
 * states, so that an answer which changes the status does not take them away while they close.
 */
export function WorkActions({ work, draft, children }: WorkActionsProps) {
  const t = useTranslations('projects')
  const tDetail = useTranslations('volunteer.detail')
  const tHackathons = useTranslations('hackathons')
  const toast = useToast()
  const share = useShareWork(work)
  const pill = useRef<HTMLSpanElement>(null)
  /** Keeps what was true when it opened: a text that nobody has read is not sent */
  const sending = useSheet<DraftCheck>()
  const unfinished = useSheet<true>()
  const withdrawal = useSheet<true>()
  const [celebrating, setCelebrating] = useState(false)
  const { id, status, hidden, handInAt } = work
  const action = primaryActionForWork({ ...work, mine: true })
  const editor = `/projects/${id}/edit`

  // The answer takes the pressed button away: the keyboard goes on from the new status, which is read out
  const acted = useRef(false)
  const busy = celebrating || Boolean(sending.value || unfinished.value || withdrawal.value)
  useLayoutEffect(() => {
    if (!acted.current || busy || document.activeElement !== document.body) return
    pill.current?.focus({ preventScroll: true })
    acted.current = false
  }, [status, busy])

  const send = () => {
    if (!draft) return
    acted.current = true
    if (Object.keys(draft.missing).length > 0) unfinished.show(true)
    else sending.show(draft)
  }

  return (
    <div className="flex flex-col gap-4" data-testid="work-actions" data-state={status}>
      <div className="flex flex-wrap items-center gap-2">
        <span ref={pill} tabIndex={-1} className="inline-flex max-w-full rounded-full">
          <StatusPill
            kind="work_status"
            status={status}
            size="md"
            label={t(`status.${status}`)}
            data-testid="work-status"
          />
        </span>
        {work.round > 1 && <Tag tone="quiet" label={t('round', { n: work.round })} data-testid="work-round" />}
        {work.defended && <Tag label={t('defended')} data-testid="work-defended" />}
      </div>
      {children}

      <div className="flex flex-col gap-2 empty:hidden">
        {action === 'submit' && (
          <>
            {handInAt ? (
              <Button block href={`/hackathons/${handInAt}`} data-testid="work-hand-in">
                {tHackathons('upload')}
              </Button>
            ) : (
              <Button block onClick={send} data-testid="work-submit">
                {t('submit')}
              </Button>
            )}
            <Button variant="soft" block href={editor} data-testid="work-edit">
              {t('edit')}
            </Button>
          </>
        )}
        {action === 'revise' && (
          <Button block href={editor} data-testid="work-revise">
            {t('revise')}
          </Button>
        )}
        {status === 'submitted' && (
          <>
            <p className="text-small text-muted">
              {work.final ? t('lockedFinal') : t('usuallyReviewed', { n: REVIEW_TURNAROUND_FALLBACK_DAYS })}
            </p>
            {!work.final && (
              <Button
                variant="ghost"
                block
                onClick={() => {
                  acted.current = true
                  withdrawal.show(true)
                }}
                data-testid="work-withdraw"
              >
                {t('withdraw')}
              </Button>
            )}
          </>
        )}
        {/* Nobody could open the address of a hidden work */}
        {action === 'share' && !hidden && (
          <Button block onClick={() => void share()} data-testid="work-share">
            {tDetail('shareLink')}
          </Button>
        )}
        {action === 'certificate' && (
          <Button block href="/me/certificates" data-testid="work-certificate">
            {tDetail('openCertificate')}
          </Button>
        )}
      </div>

      {unfinished.value && <UnfinishedSheet {...unfinished.sheet} missing={draft?.missing ?? {}} editor={editor} />}
      {sending.value && (
        <SendSheet
          {...sending.sheet}
          workId={id}
          draft={sending.value}
          onSent={(first) => (first ? setCelebrating(true) : toast.show({ message: t('sent.title') }))}
        />
      )}
      {withdrawal.value && <WithdrawSheet {...withdrawal.sheet} workId={id} />}
      {celebrating && <SentScreen onClose={() => setCelebrating(false)} />}
    </div>
  )
}

/**
 * What is still missing in a draft, and the way to it. Nothing is sent. The page behind may be read again while it is open:
 * it goes when nothing is missing any more, with the last list in sight.
 */
function UnfinishedSheet({
  missing: now,
  editor,
  ...sheet
}: SheetState & { missing: DraftCheck['missing']; editor: string }) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const tHome = useTranslations('home')
  const message = useMessage()
  const complete = Object.keys(now).length === 0
  const [missing, setMissing] = useState(now)
  if (!complete && missing !== now) setMissing(now)
  const close = useEffectEvent(sheet.onClose)
  useEffect(() => {
    if (complete) close()
  }, [complete])
  return (
    <Sheet
      {...sheet}
      art="clipboard"
      title={t('notReadyTitle')}
      footer={
        <>
          <Button block href={editor} data-testid="work-unfinished-edit">
            {tHome('cta.draft')}
          </Button>
          <Button variant="ghost" block onClick={sheet.onClose}>
            {tUi('cancel')}
          </Button>
        </>
      }
      data-testid="work-unfinished"
    >
      <ul className="flex list-disc flex-col gap-2 pl-5 text-body">
        {Object.entries(missing).map(([field, mistake]) => (
          <li key={field}>{message(mistake!.key, mistake!.values)}</li>
        ))}
      </ul>
    </Sheet>
  )
}

/** Sends the draft as it is saved. The box about the surname stands here, as at the end of the builder (N5). */
function SendSheet({
  workId,
  draft,
  onSent,
  ...sheet
}: SheetState & { workId: string; draft: DraftCheck; onSent: (first: boolean) => void }) {
  const message = useMessage()
  const router = useRouter()
  const [pending, act] = useAct()
  const box = useRef<HTMLDivElement>(null)
  const invalid = useFocusInvalid(box)
  const { viewerId, version, reviewers } = draft
  const { reviewer, pick, forget } = useReviewer({
    of: { viewerId, id: workId, hackathonId: null },
    reviewers,
    before: draft.reviewer?.id ?? null,
  })
  const [asked, setAsked] = useState(draft.asksSurname)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string>()

  const send = () => {
    invalid.arm()
    if (asked && !confirmed) return setError(message(surnameError(draft.isAuthor)))
    void act(() => submitWork({ workId, version, reviewerId: reviewer?.id, noSurnameConfirmed: confirmed }), {
      onOk: ({ firstSubmit }) => {
        forget()
        sheet.onClose()
        onSent(firstSubmit)
      },
      onError: ({ field }, text) => {
        // A teammate has added a file since the page was read
        if (field === 'noSurname') {
          setAsked(true)
          setError(text)
          return true
        }
        // The draft is no longer the one on this page: it says why, and reads it again
        sheet.onClose()
        router.refresh()
      },
    })
  }

  return (
    <SubmitSheet {...sheet} reviewer={reviewer?.name ?? null} again={false} pending={pending} onConfirm={send}>
      <div ref={box} className="mt-4 flex flex-col gap-4">
        <ReviewerField reviewers={reviewers} reviewer={reviewer?.id ?? null} onReviewer={pick} />
        {asked && (
          <SurnameBox
            isAuthor={draft.isAuthor}
            error={error}
            checked={confirmed}
            onChange={(event) => {
              invalid.disarm()
              setConfirmed(event.target.checked)
              setError(undefined)
            }}
          />
        )}
      </div>
    </SubmitSheet>
  )
}

function WithdrawSheet({ workId, ...sheet }: SheetState & { workId: string }) {
  const t = useTranslations('projects')
  const router = useRouter()
  const [, act] = useAct()
  return (
    <ConfirmSheet
      {...sheet}
      art="envelope"
      title={t('withdrawTitle')}
      body={t('withdrawBody')}
      confirmLabel={t('withdraw')}
      onConfirm={() =>
        act(() => withdrawWork({ workId }), {
          done: t('withdrawn'),
          onOk: sheet.onClose,
          onError: () => {
            // A teacher was faster: the page shows the decision
            sheet.onClose()
            router.refresh()
          },
        })
      }
      data-testid="work-withdraw-sheet"
    />
  )
}

/** After the first work ever that this student has sent (P4-S5): the same moment as in `WorkSent` of the builder. */
function SentScreen({ onClose }: { onClose: () => void }) {
  const t = useTranslations('projects.sent')
  const tUi = useTranslations('ui')
  return (
    <CelebrationScreen
      art="document"
      title={t('firstTitle')}
      body={t('body', { n: REVIEW_TURNAROUND_FALLBACK_DAYS })}
      primary={
        {
          href: '/projects?seg=works&chip=mine',
          children: t('toMine'),
          'data-testid': 'work-sent-mine',
        } as ButtonProps
      }
      secondary={{ children: tUi('close'), 'data-testid': 'work-sent-close' } as ButtonProps}
      onClose={onClose}
      data-testid="work-sent"
    />
  )
}
