'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { TextArea } from '@/components/ui/text-area'
import { useAct } from '@/lib/use-act'
import { cancelInitiative } from '../actions'

const MAX = 300

type CancelInitiativeSheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  initiativeId: string
}

/** «Отменить акцию»: everyone who signed up reads the reason, so it is required (P3-S10). */
export function CancelInitiativeSheet({ onAfterClose, ...props }: CancelInitiativeSheetProps) {
  // Every opening starts empty; `useAct` stays here, because it looks after the focus once the sheet has gone
  const [round, setRound] = useState(0)
  const act = useAct()
  return (
    <CancelForm
      key={round}
      {...props}
      act={act}
      onAfterClose={() => {
        setRound((n) => n + 1)
        onAfterClose?.()
      }}
    />
  )
}

function CancelForm({
  open,
  onClose,
  onAfterClose,
  initiativeId,
  act: [pending, act],
}: CancelInitiativeSheetProps & { act: ReturnType<typeof useAct> }) {
  const t = useTranslations('teacher.initiatives')
  const tVolunteer = useTranslations('volunteer')
  const tSchool = useTranslations('teacher.school')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  return (
    <FormSheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      art="megaphone"
      title={t('cancelTitle')}
      description={t('cancelBody')}
      submitLabel={t('cancelConfirm')}
      submitTestId="cancel-sheet-confirm"
      pending={pending}
      onSubmit={() =>
        act(() => cancelInitiative({ initiativeId, reason }), {
          done: tVolunteer('cancelled'),
          onOk: onClose,
          onError: ({ field }) => {
            if (field !== 'reason') return false
            setError(tSchool('reasonHint'))
            return true
          },
        })
      }
      data-testid="cancel-sheet"
    >
      <TextArea
        label={t('reason')}
        hint={tSchool('reasonHint')}
        error={error}
        counter={MAX}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          setError(undefined)
        }}
        data-testid="cancel-sheet-reason"
      />
    </FormSheet>
  )
}
