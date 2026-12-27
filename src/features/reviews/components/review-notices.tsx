'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Notice } from '@/components/ui/notice'
import { showWorkAgain } from '@/features/reports/actions'
import { useMessage } from '@/i18n/use-message'
import type { AppError } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import type { ReviewWork } from '../types'

/** What has become of a decision that did not reach the work. `changed`: the work is here again and can be decided on */
export type Conflict = { kind: 'decided' | 'withdrawn' | 'changed'; error: AppError }
const KIND: Record<string, Conflict['kind']> = {
  'teacher.review.alreadyDone': 'decided',
  'teacher.initiatives.decided': 'decided',
  'teacher.review.withdrawn': 'withdrawn',
  'errors.work_changed': 'changed',
}
/** null: a refusal of another kind, which a toast explains */
export const conflictOf = (error: AppError): Conflict | null => {
  const kind = KIND[error.key]
  return kind ? { kind, error } : null
}

type ConflictNoticeProps = {
  conflict: Conflict
  /** What the teacher has written in vain: it stays here to be read and copied */
  comment: string
  /** A sheet is still sliding out: the notice takes the focus after it */
  waiting: boolean
}

/** «Работа уже проверена: {name}.» The first decision wins, and nothing that was written here has reached the student. */
export function ConflictNotice({ conflict: { kind, error }, comment, waiting }: ConflictNoticeProps) {
  const t = useTranslations('teacher.review')
  const message = useMessage()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!waiting) box.current?.focus() // it stands above the button that was pressed, often out of sight
  }, [waiting, error])
  return (
    <div ref={box} tabIndex={-1} className="rounded-option">
      <Notice
        tone={kind === 'changed' ? 'warning' : 'info'}
        title={message(error.key, error.values)}
        data-testid={`review-notice-${kind}`}
      >
        {kind !== 'changed' && comment && (
          <>
            <p>{t('notSent')}</p>
            <p className="mt-1 whitespace-pre-line wrap-anywhere" data-testid="review-not-sent">
              {comment}
            </p>
          </>
        )}
      </Notice>
    </div>
  )
}

type HiddenNoticeProps = {
  work: Pick<ReviewWork, 'id' | 'hidden'>
  canModerate: boolean
  title: RefObject<HTMLHeadingElement | null>
}

/** Out of sight by reports or by the school. Whoever moderates decides on the reports first, or shows it again here (G2). */
export function HiddenNotice({ work: { id, hidden }, canModerate, title }: HiddenNoticeProps) {
  const t = useTranslations('teacher.review')
  const question = useSheet<true>()
  const [, act] = useAct()
  // The pressed button leaves with the notice: the keyboard goes on from the title
  const shown = useRef(false)
  useLayoutEffect(() => {
    if (!shown.current || hidden || question.value) return
    shown.current = false
    if (document.activeElement === document.body) title.current?.focus({ preventScroll: true })
  }, [hidden, question.value, title])
  return (
    <>
      {hidden && (
        <Notice
          tone="warning"
          action={
            canModerate &&
            (hidden === 'reports' ? (
              <Button variant="white" size="sm" href="/teacher/school?view=reports" data-testid="review-to-reports">
                {t('toReports')}
              </Button>
            ) : (
              <Button variant="white" size="sm" onClick={() => question.show(true)} data-testid="review-show-again">
                {t('showAgain')}
              </Button>
            ))
          }
          data-testid="review-hidden"
        >
          {hidden === 'reports' ? t('hidden.reports') : t('hidden.moderation')}
        </Notice>
      )}
      {/* Outside the notice, which leaves the page as soon as the work is back */}
      {question.value && (
        <ConfirmSheet
          {...question.sheet}
          art="compass"
          title={t('showAgainTitle')}
          body={t('showAgainBody')}
          confirmLabel={t('showAgain')}
          onConfirm={() =>
            act(() => showWorkAgain({ workId: id }), {
              done: t('shownAgain'),
              onOk: () => {
                shown.current = true
                question.close()
              },
              onError: question.close,
            })
          }
          data-testid="review-show-again-sheet"
        />
      )}
    </>
  )
}
