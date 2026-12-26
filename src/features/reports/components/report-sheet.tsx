'use client'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { FormSheet } from '@/components/ui/form-sheet'
import { Glyph } from '@/components/ui/glyph'
import { Notice } from '@/components/ui/notice'
import { OptionRow } from '@/components/ui/option-row'
import { TextArea } from '@/components/ui/text-area'
import { fieldErrors, type FieldErrors } from '@/features/works/field-errors'
import { useMessage } from '@/i18n/use-message'
import { useAct } from '@/lib/use-act'
import { createReport } from '../actions'
import { REPORT_DETAILS_MAX, REPORT_REASONS, reportSchema, type ReportReason, type ReportTarget } from '../schemas'

type ReportSheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  /** What the report is about; never one's own work, team or action */
  target: ReportTarget
}

/**
 * «Пожаловаться» (P4-S20): a reason and, if the student wants, a few words. The adults of the school read it. Only for a
 * page that has started: it stands in <body>, because a turned tablet may hide the picture whose menu has opened it.
 */
export function ReportSheet({ onAfterClose, ...props }: ReportSheetProps) {
  const [round, setRound] = useState(0) // every opening starts with an empty form
  const act = useAct()
  return createPortal(
    <ReportForm
      key={round}
      {...props}
      act={act}
      onAfterClose={() => {
        setRound((n) => n + 1)
        onAfterClose?.()
      }}
    />,
    document.body,
  )
}

function ReportForm({
  open,
  onClose,
  onAfterClose,
  target,
  act: [pending, act],
}: ReportSheetProps & { act: ReturnType<typeof useAct> }) {
  const t = useTranslations('common.report')
  const message = useMessage()
  const reasonId = useId()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [details, setDetails] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const errorOf = (field: 'reason' | 'details') => {
    const error = errors[field]
    return error && message(error.key, error.values)
  }
  const reasonError = errorOf('reason')
  const label: Record<ReportReason, string> = {
    personal_data: t('reason.personal_data'),
    bullying: t('reason.bullying'),
    plagiarism: t('reason.plagiarism'),
    inappropriate: t('reason.inappropriate'),
    spam: t('reason.spam'),
    other: t('reason.other'),
  }

  const submit = () => {
    const report = { targetType: target.type, targetId: target.id, reason, details }
    const checked = reportSchema.safeParse(report)
    const wrong = checked.success ? {} : fieldErrors(checked.error)
    setErrors(wrong)
    if (wrong.reason || wrong.details) return
    return act(() => createReport(report), {
      done: t('sent'),
      onOk: onClose,
      onError: ({ key, values, field }) => {
        // The rest, e.g. too many reports today, is said above the button and stays there
        if (field !== 'reason' && field !== 'details') return false
        setErrors({ [field]: { key, values } })
        return true
      },
    })
  }

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      size="tall"
      title={t('button')}
      submitLabel={t('send')}
      submitTestId="report-submit"
      pending={pending}
      onSubmit={submit}
      data-testid="report-sheet"
    >
      {/* First, and whatever the reason is: nobody should have to look for it. The focus starts here too: at the first
          reason, text at 200 % would have scrolled this out of sight. */}
      <Notice tone="warning" tabIndex={-1} data-autofocus className="focus:outline-hidden" data-testid="report-danger">
        {t('danger')}
      </Notice>
      {/* Not a `FieldGroup`: its message stands under the options, which here is out of sight on a phone */}
      <fieldset role="radiogroup" aria-describedby={reasonError ? reasonId : undefined} className="min-w-0">
        <legend className="mb-2 text-small text-muted">{t('reasonLabel')}</legend>
        {reasonError && (
          <p id={reasonId} className="mb-2 flex items-start gap-1.5 text-small text-danger-ink">
            <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
            <span>{reasonError}</span>
          </p>
        )}
        <div className="flex flex-col gap-2">
          {REPORT_REASONS.map((one, i) => (
            <OptionRow
              key={one}
              type="radio"
              name="report-reason"
              inputValue={one}
              label={label[one]}
              checked={reason === one}
              onChange={() => {
                setReason(one)
                setErrors({ ...errors, reason: undefined })
              }}
              // A group cannot hold the focus itself
              data-invalid={i === 0 && reasonError ? true : undefined}
              data-testid={`report-reason-${one}`}
            />
          ))}
        </div>
      </fieldset>
      <TextArea
        label={t('details')}
        counter={REPORT_DETAILS_MAX}
        error={errorOf('details')}
        value={details}
        onChange={(e) => {
          setDetails(e.target.value)
          setErrors({ ...errors, details: undefined })
        }}
        data-testid="report-details"
      />
    </FormSheet>
  )
}
