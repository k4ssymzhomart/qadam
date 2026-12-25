'use client'
import { useTranslations } from 'next-intl'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { Sheet } from '@/components/ui/sheet'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { JOIN_STATUS, type JoinTarget } from '@/components/volunteer/join-action'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { leaveInitiative } from '../actions'
import { toEventCardViewer } from '../join-state'
import type { InitiativeFormat, JoinState } from '../types'
import { DeleteDraftSheet } from './delete-draft-sheet'
import { JoinButton } from './join-button'

type JoinPanelProps = {
  initiative: Omit<JoinTarget, 'isToday'>
  /** The part of `InitiativeDetail` it needs, spelled out: that type lives in a server-only module */
  detail: {
    state: JoinState
    format: InitiativeFormat
    hoursLabel: string | null
    queue: number | null
    canLeave: boolean
    overlap: string | null
    myHoursLabel: string | null
    certificateCode: string | null
    reason: string | null
  }
}

/** These states bring words of their own instead of the button and its pill */
const WITHOUT_JOIN: readonly JoinState[] = ['confirmed', 'cancelled', 'past', 'ownPending', 'ownDraft']

/**
 * What the student can do with this action now: the words block of docs/02 §7.7 [F2.2]. One ink action at most. The
 * `JoinButton` stays in place from «Записаться» to «В списке», so its answer and the focus survive the page's refresh.
 */
export function JoinPanel({ initiative, detail }: JoinPanelProps) {
  const t = useTranslations('volunteer')
  const tHome = useTranslations('home')
  const { state, queue, reason } = detail
  const root = useRef<HTMLDivElement>(null)
  const leave = useSheet<'registered' | 'waitlisted'>()
  const removal = useSheet<true>()
  const [leaving, act] = useAct()
  const left = useRef(false)

  const confirmLeave = () =>
    act(() => leaveInitiative({ initiativeId: initiative.id }), {
      done: t(leave.value === 'waitlisted' ? 'leftWaitlistToast' : 'leftToast'),
      onOk: () => {
        left.current = true
        leave.close()
      },
    })
  // The button that opened the sheet goes with the registration, before or after the sheet has closed: the keyboard
  // goes on from what stands there then
  useLayoutEffect(() => {
    if (!left.current || leave.value || document.activeElement !== document.body) return
    root.current?.querySelector<HTMLElement>(`button, [${JOIN_STATUS}]`)?.focus({ preventScroll: true })
    left.current = false
  }, [state, leave.value])

  return (
    <div ref={root} className="flex flex-col gap-4" data-testid="volunteer-join-panel" data-state={state}>
      {state === 'cancelled' && (
        <Notice tone="danger" title={t('cancelled')}>
          {reason && t('detail.cancelReason', { reason })}
        </Notice>
      )}
      {/* The status comes first, a button takes the whole line under the tags */}
      <div className="group/words flex flex-wrap items-center gap-x-2 gap-y-4">
        <OwnWords detail={detail} />
        <Tag
          tone="quiet"
          label={t(`format.${detail.format}`)}
          className="group-has-[[data-join-status]]/words:order-1"
        />
        {detail.hoursLabel !== null && state !== 'confirmed' && (
          <Tag
            tone="skill"
            label={t('hours', { n: detail.hoursLabel })}
            className="group-has-[[data-join-status]]/words:order-1"
          />
        )}
        {!WITHOUT_JOIN.includes(state) && (
          <JoinButton
            // «Мой QR на событие» stands below, on any day
            initiative={{ ...initiative, isToday: false }}
            viewer={toEventCardViewer(state)}
            waitlistPosition={state === 'waitlisted' ? queue : null}
            entry="detail"
            size="lg"
            overlapTitle={detail.overlap}
          />
        )}
      </div>

      {state === 'waitlist' && queue !== null && (
        <p className="text-small text-muted">{t('detail.waitPositionNext', { n: queue })}</p>
      )}
      {state === 'registered' && (
        <Button href="/me/qr" block data-testid="volunteer-qr-button">
          {tHome('cta.qr')}
        </Button>
      )}
      {state === 'registered' && detail.canLeave && (
        <Button variant="ghost" block onClick={() => leave.show('registered')} data-testid="volunteer-cancel-button">
          {t('cancel')}
        </Button>
      )}
      {state === 'waitlisted' && detail.canLeave && (
        <Button variant="ghost" block onClick={() => leave.show('waitlisted')} data-testid="volunteer-leave-queue">
          {t('leaveWaitlist')}
        </Button>
      )}
      {state === 'pending' && <Notice tone="info">{t('detail.awaitConfirmBody')}</Notice>}
      {state === 'confirmed' && detail.certificateCode && (
        <Button variant="soft" block href="/me/certificates" data-testid="volunteer-certificate-link">
          {t('detail.openCertificate')}
        </Button>
      )}
      {state === 'ownPending' && <Notice tone="info">{t('detail.approvalBody')}</Notice>}
      {state === 'ownDraft' && (
        <>
          {reason && <Notice tone="warning">{t('detail.returned', { reason })}</Notice>}
          <Button href={`/volunteer/new?edit=${initiative.id}`} block data-testid="volunteer-fix-resend">
            {reason ? t('fixResend') : tHome('cta.draft')}
          </Button>
          <Button variant="ghost" block onClick={() => removal.show(true)} data-testid="volunteer-delete-draft">
            {t('detail.deleteDraft')}
          </Button>
        </>
      )}

      {leave.value && (
        <LeaveSheet
          {...leave.sheet}
          queue={leave.value === 'waitlisted'}
          pending={leaving}
          onConfirm={() => void confirmLeave()}
        />
      )}
      {removal.value && <DeleteDraftSheet {...removal.sheet} initiativeId={initiative.id} audience="student" />}
    </div>
  )
}

/** The pill of a state without a join button */
function OwnWords({ detail: { state, myHoursLabel } }: Pick<JoinPanelProps, 'detail'>): ReactNode {
  const t = useTranslations('volunteer')
  switch (state) {
    case 'confirmed':
      return (
        <StatusPill
          kind="signup_status"
          status="attended"
          confirmed
          size="md"
          label={myHoursLabel === null ? t('status.confirmed') : t('detail.confirmedHours', { n: myHoursLabel })}
          data-testid="volunteer-status-pill"
        />
      )
    case 'past':
      return <StatusPill kind="initiative_status" status="completed" size="md" label={t('past')} />
    case 'ownPending':
      return <StatusPill kind="initiative_status" status="pending_approval" size="md" label={t('awaitApproval')} />
    case 'ownDraft':
      return <StatusPill kind="initiative_status" status="draft" size="md" label={t('initiativeStatus.draft')} />
    default:
      return null
  }
}

type LeaveSheetProps = SheetState & { queue: boolean; pending: boolean; onConfirm: () => void }

/** «Отменить запись?», or the same about the queue (P3-S6). An error stays in the sheet, for another try. */
function LeaveSheet({ queue, pending, onConfirm, ...sheet }: LeaveSheetProps) {
  const t = useTranslations('volunteer')
  return (
    <Sheet
      {...sheet}
      dismissible={!pending}
      art="alarm"
      title={t(queue ? 'detail.leaveQueueTitle' : 'detail.cancelTitle')}
      description={t(queue ? 'detail.leaveQueueBody' : 'detail.cancelBody')}
      footer={
        <>
          <Button
            block
            loading={pending}
            onClick={() => sheet.open && onConfirm()}
            data-testid={queue ? 'volunteer-leave-queue-confirm' : 'volunteer-cancel-confirm'}
          >
            {t(queue ? 'leaveWaitlist' : 'cancel')}
          </Button>
          <Button variant="ghost" block disabled={pending} onClick={sheet.onClose}>
            {t('stay')}
          </Button>
        </>
      }
      data-testid="volunteer-leave-sheet"
    />
  )
}
