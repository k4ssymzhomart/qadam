'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormSheet } from '@/components/ui/form-sheet'
import { TextArea } from '@/components/ui/text-area'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { setTeacherStatus } from '../actions'

const MAX = 300
type Decision = { userId: string; status: 'rejected' | 'revoked' }

/** «Отклонить» and «Отозвать доступ»: the teacher reads the reason, so it is required (P2-S13). */
export function ReasonButton(props: Decision) {
  const t = useTranslations('teacher.school')
  const { value, show, sheet } = useSheet<true>()
  // Here and not in the sheet: this button leaves with the decision, and `useAct` then looks after the focus
  const [pending, act] = useAct()
  const label = t(props.status === 'rejected' ? 'reject' : 'revokeAccess')
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => show(true)} data-testid={`school-teacher-${props.status}`}>
        {label}
      </Button>
      {value && <ReasonSheet {...props} label={label} sheet={sheet} pending={pending} act={act} />}
    </>
  )
}

type ReasonSheetProps = Decision & {
  label: string
  sheet: SheetState
  pending: boolean
  act: ReturnType<typeof useAct>[1]
}

function ReasonSheet({ userId, status, label, sheet, pending, act }: ReasonSheetProps) {
  const t = useTranslations('teacher.school')
  const tUi = useTranslations('ui')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  return (
    <FormSheet
      {...sheet}
      art="envelope"
      title={t(status === 'rejected' ? 'rejectTitle' : 'revokeAccessTitle')}
      submitLabel={label}
      submitTestId="reason-save"
      pending={pending}
      onSubmit={() =>
        act(() => setTeacherStatus({ userId, status, reason }), {
          done: tUi('done'),
          onOk: sheet.onClose,
          onError: ({ field }) => {
            if (field !== 'reason') return false
            setError(t('reasonHint'))
            return true
          },
        })
      }
      data-testid="reason-sheet"
    >
      <TextArea
        label={t('reason')}
        hint={t('reasonHint')}
        error={error}
        counter={MAX}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          setError(undefined)
        }}
        data-testid="reason-text"
      />
    </FormSheet>
  )
}
