'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { FormSheet } from '@/components/ui/form-sheet'
import { TextArea } from '@/components/ui/text-area'
import type { AppError } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { hideReportedWork, keepReportedItem } from '../actions'
import { HIDE_REASON, hideWorkSchema } from '../schemas'
import type { ReportGroup } from '../types'

type ReportDecisionProps = {
  target: ReportGroup['target']
  /** null: the thing is gone, and only its reports are left */
  title: string | null
  canHide: boolean
  /** Of the newest report on the screen: a later one that nobody has read stays open */
  seen: string
}

/**
 * «Скрыть» asks for the reason, then once more; «Оставить» asks once (P5-S8). The question lies over the reason, so
 * «Отмена» leads back to the text. The row leaves with the answer, also when somebody else has decided meanwhile.
 */
export function ReportDecision({ target, title, canHide, seen }: ReportDecisionProps) {
  const t = useTranslations('teacher.school')
  const writing = useSheet<true>()
  const hiding = useSheet<true>()
  const keeping = useSheet<true>()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()

  const name = title ?? t('itemGone')
  const hide = { workId: target.id, reason }
  const closeAll = () => {
    writing.close()
    hiding.close()
    keeping.close()
  }
  /** The queue has been read again: there is nothing left to try here */
  const stale = ({ key }: AppError) => {
    if (key === 'admin.alreadyDecided') closeAll()
  }

  return (
    <>
      {canHide && (
        <Button
          variant="soft"
          size="sm"
          aria-label={t('hideNamed', { title: name })}
          onClick={() => writing.show(true)}
          data-testid="school-report-hide"
        >
          {t('hide')}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('keepNamed', { title: name })}
        onClick={() => keeping.show(true)}
        data-testid="school-report-keep"
      >
        {t('keep')}
      </Button>

      {writing.value && (
        <FormSheet
          {...writing.sheet}
          art="shield"
          title={t('hideWork')}
          description={name}
          submitLabel={t('hide')}
          submitTestId="school-report-hide-next"
          pending={pending}
          onSubmit={() => {
            if (hideWorkSchema.safeParse(hide).success) hiding.show(true)
            else setError(t('reasonHint'))
          }}
          data-testid="school-report-hide-sheet"
        >
          <TextArea
            label={t('hideReason')}
            hint={t('reasonHint')}
            error={error}
            counter={HIDE_REASON.max}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value)
              setError(undefined)
            }}
            data-testid="school-report-hide-reason"
          />
        </FormSheet>
      )}
      {hiding.value && (
        <ConfirmSheet
          {...hiding.sheet}
          art="shield"
          title={t('hideTitle')}
          body={t('hideBody')}
          confirmLabel={t('hideWork')}
          confirmTestId="school-report-confirm"
          onConfirm={() =>
            act(() => hideReportedWork(hide), {
              done: t('hiddenToast'),
              onOk: closeAll,
              onError: (refusal) => {
                if (refusal.field !== 'reason') return stale(refusal)
                hiding.close()
                setError(t('reasonHint'))
                return true
              },
            })
          }
          data-testid="school-report-hide-question"
        />
      )}
      {keeping.value && (
        <ConfirmSheet
          {...keeping.sheet}
          art="shield"
          title={t('keepTitle')}
          body={t('keepBody')}
          confirmLabel={t('keep')}
          confirmTestId="school-report-confirm"
          onConfirm={() =>
            act(() => keepReportedItem({ targetType: target.type, targetId: target.id, seen }), {
              done: t('keptToast'),
              onOk: closeAll,
              onError: stale,
            })
          }
          data-testid="school-report-keep-question"
        />
      )}
    </>
  )
}
