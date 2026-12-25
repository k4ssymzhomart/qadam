'use client'
import { useTranslations } from 'next-intl'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { useToast } from '@/components/ui/toast'
import { useMessage } from '@/i18n/use-message'
import { useRun } from '@/lib/use-run'
import { deleteDraft } from '../actions'

type DeleteDraftSheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  initiativeId: string
  /** «ты» or «вы» */
  audience: 'student' | 'staff'
}

/** «Удалить черновик»: the page of the draft goes with it, so the action answers with the list it came from. */
export function DeleteDraftSheet({ open, onClose, onAfterClose, initiativeId, audience }: DeleteDraftSheetProps) {
  const t = useTranslations('volunteer.detail')
  const tTeacher = useTranslations('teacher.initiatives')
  const message = useMessage()
  const toast = useToast()
  const [, run] = useRun()
  const confirm = () =>
    run(
      async () => {
        const result = await deleteDraft({ initiativeId })
        if (!result.ok) toast.show({ message: message(result.error.key), tone: 'error' })
      },
      {
        onRedirect: () => {
          onClose()
          toast.show({ message: t('draftDeleted') })
        },
      },
    )
  return (
    <ConfirmSheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      art="trash"
      title={audience === 'staff' ? tTeacher('deleteTitle') : t('deleteDraftConfirmTitle')}
      body={t('deleteDraftConfirmBody')}
      confirmLabel={t('deleteDraft')}
      onConfirm={confirm}
      data-testid="delete-draft-sheet"
    />
  )
}
