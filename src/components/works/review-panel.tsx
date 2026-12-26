'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { checkReview, type ReviewFieldErrors, type ReviewValues } from '@/features/reviews/schemas'
import type { ReviewSaved } from '@/features/reviews/types'
import { almatyToday } from '@/lib/almaty'
import type { ActionResult, AppError } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useDesktop } from '@/lib/use-desktop'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import type { SheetState } from '@/lib/use-sheet'
import type { ReviewDraft } from './review-draft'
import { ReviewFields, type ReviewMode } from './review-fields'

type ReviewPanelProps = {
  mode: ReviewMode
  draft: ReviewDraft
  /** `reviewWork` with the id and the version of the work on the screen */
  action: (values: ReviewValues) => Promise<ActionResult<ReviewSaved>>
  onSaved?: (saved: ReviewSaved) => void
  /** A refusal that belongs to no field. Answer true when the screen says it itself, or it becomes a toast */
  onRefused?: (error: AppError) => boolean | void
  /** On phones and tablets: a tall sheet. Without it the panel is a form in its place on the page, from 1200 px only */
  sheet?: SheetState
}

const isField = (field?: string): field is keyof ReviewFieldErrors =>
  field === 'grade' || field === 'comment' || field === 'defended' || field === 'defendedOn'

/** Nothing is left to decide here: the student or a colleague was faster. The sheet closes, the draft stays (G3). */
const OVER: readonly string[] = [
  'errors.work_changed',
  'teacher.review.alreadyDone',
  'teacher.review.withdrawn',
  'teacher.initiatives.decided',
]

/** What a teacher decides about a work (docs/02 §5.7.16) [F3.4, F4.1]. One ink button, and it says the decision. */
export function ReviewPanel({ mode, draft, action, onSaved, onRefused, sheet }: ReviewPanelProps) {
  const t = useTranslations('teacher.review')
  const tUi = useTranslations('ui')
  const today = useToday()
  const desktop = useDesktop(true)
  const [pending, act] = useAct()
  const [errors, setErrors] = useState<ReviewFieldErrors>({})
  const saved = useRef(false)

  const { grade, comment, defended, defendedOn } = draft.value
  const decision = mode === 'decide' ? draft.value.decision : mode === 'reopen' ? 'needs_revision' : 'reviewed'
  const values: ReviewValues = {
    expected: mode === 'decide' ? 'submitted' : 'reviewed',
    decision,
    grade: mode === 'decide' ? grade : null,
    comment: mode === 'defence' ? null : comment,
    defended: defended ?? mode === 'defence',
    defendedOn: defendedOn ?? today,
  }
  const words = {
    decide: { title: t('panelTitle'), submitLabel: decision === 'reviewed' ? t('accept') : t('return') },
    reopen: { title: t('reopen'), submitLabel: t('reopen'), description: t('reopenHint') },
    defence: { title: t('recordDefence'), submitLabel: t('recordDefence') },
  }[mode]
  const done = mode === 'defence' ? t('defenceSaved') : decision === 'reviewed' ? t('saved') : tUi('saved')

  const submit = () => {
    const wrong = checkReview(values, today)
    setErrors(wrong)
    if (Object.keys(wrong).length > 0) return
    return act(() => action(values), {
      done,
      onOk: (answer) => {
        if (sheet) {
          saved.current = true // the fields empty themselves when nobody sees them any more
          sheet.onClose()
        } else draft.clear()
        onSaved?.(answer)
      },
      onError: (error) => {
        if (isField(error.field)) {
          setErrors({ [error.field]: error })
          return true
        }
        if (OVER.includes(error.key)) sheet?.onClose()
        return onRefused?.(error)
      },
    })
  }
  const fields = (
    <ReviewFields
      mode={mode}
      values={values}
      today={today}
      errors={errors}
      onChange={(field, value) => {
        draft.change(field, value)
        setErrors(field === 'decision' ? {} : { ...errors, [field]: undefined })
      }}
    />
  )

  if (!sheet) {
    if (!desktop) return null // one form at a time: this is the second one while the sheet is open
    return (
      <Pane {...words} pending={pending} onSubmit={submit}>
        {fields}
      </Pane>
    )
  }
  return (
    <FormSheet
      {...sheet}
      onAfterClose={() => {
        if (saved.current) {
          saved.current = false
          draft.clear()
        }
        sheet.onAfterClose()
      }}
      {...words}
      size="tall"
      submitTestId="review-submit"
      pending={pending}
      onSubmit={submit}
      data-testid="review-panel"
    >
      {fields}
    </FormSheet>
  )
}

type PaneProps = {
  title: string
  description?: string
  submitLabel: string
  pending: boolean
  onSubmit: () => unknown
  children: ReactNode
}

/** The same form without a sheet around it, on a white pane (docs/02 §6.8). */
function Pane({ title, description, submitLabel, pending, onSubmit, children }: PaneProps) {
  const titleId = useId()
  const descriptionId = useId()
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)
  return (
    <form
      ref={form}
      noValidate
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // scroll-mb: what gets the focus stands clear of the button (WCAG 2.4.11)
      className="flex flex-col gap-4 max-lg:hidden **:scroll-mb-28"
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (pending) return
        arm()
        void onSubmit()
      }}
      onInput={disarm}
      data-testid="review-panel"
    >
      <h2 id={titleId} className="text-heading">
        {title}
      </h2>
      {description && (
        <p id={descriptionId} className="text-body text-muted">
          {description}
        </p>
      )}
      {children}
      {/* As in the sheet it is always in sight, also where the pane is taller than the window */}
      <div className="sticky bottom-0 z-(--z-sticky) -mb-4 border-t border-line bg-white py-4">
        <Button type="submit" block loading={pending} data-testid="review-submit">
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

const onReturn = (changed: () => void) => {
  document.addEventListener('visibilitychange', changed)
  return () => document.removeEventListener('visibilitychange', changed)
}
/** The day in Almaty, also in a tab that has been open since yesterday. The server leaves the field empty. */
const useToday = () =>
  useSyncExternalStore(
    onReturn,
    () => almatyToday(),
    () => '',
  )
