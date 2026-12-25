'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { Stepper } from '@/components/ui/stepper'
import { TextArea } from '@/components/ui/text-area'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { adjustHours, setSignupHours } from '../actions'
import type { AttendanceRowData } from '../types'

const MAX_REASON = 300

type HoursSheetProps = SheetState & {
  row: AttendanceRowData
  act: ReturnType<typeof useAct>
}

/** «Изменить часы» of one participant (P3-S18); after the confirmation it is the school's correction (P3-S21). */
export function HoursSheet({ row, act: [pending, act], ...sheet }: HoursSheetProps) {
  const t = useTranslations('attendance.hoursSheet')
  const tBoard = useTranslations('attendance.board')
  const tUi = useTranslations('ui')
  const [hours, setHours] = useState(row.hours)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const { signupId, confirmed } = row

  const save = () => {
    if (reason.trim().length < 3) return setError(t('reasonHint'))
    return act(
      () => (confirmed ? adjustHours({ signupId, hours, note: reason }) : setSignupHours({ signupId, hours, reason })),
      {
        done: tUi('done'),
        onOk: sheet.onClose,
        onError: ({ field }) => {
          if (field !== 'reason' && field !== 'note') return false
          setError(t('reasonHint'))
          return true
        },
      },
    )
  }

  return (
    <FormSheet
      {...sheet}
      title={tBoard('changeHours')}
      description={[row.name, row.gradeLabel].filter(Boolean).join(' · ')}
      submitLabel={t('save')}
      submitTestId="attendance-hours-save"
      pending={pending}
      onSubmit={save}
      data-testid="attendance-hours-sheet"
    >
      <Stepper
        label={t('hours')}
        min={0}
        max={24}
        step={0.5}
        value={hours}
        onChange={setHours}
        data-testid="attendance-hours-value"
      />
      <TextArea
        label={t('reason')}
        hint={t('reasonHint')}
        error={error}
        counter={MAX_REASON}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          setError(undefined)
        }}
        data-testid="attendance-hours-reason"
      />
      {confirmed && <p className="text-small text-muted">{t('adjustNote')}</p>}
    </FormSheet>
  )
}
