'use client'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { REVIEW_TURNAROUND_FALLBACK_DAYS } from '@/config/limits'

type SubmitSheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  /** The teacher the student has picked; null: any teacher of the school */
  reviewer: string | null
  /** After «Нужна доработка» the button reads «Отправить повторно» */
  again: boolean
  /** The sheet stays open and cannot be closed while it sends */
  pending: boolean
  onConfirm: () => void
  /** What the student still has to confirm here, below the rest */
  children?: ReactNode
}

/** «Отправить на проверку?»: who reads the work and how long it usually takes (P4-S5). */
export function SubmitSheet({
  open,
  onClose,
  onAfterClose,
  reviewer,
  again,
  pending,
  onConfirm,
  children,
}: SubmitSheetProps) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  return (
    <Sheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      dismissible={!pending}
      art="envelope"
      title={t('submitSheet.title')}
      description={reviewer ? t('submitSheet.reviewer', { name: reviewer }) : t('submitSheet.pool')}
      footer={
        <>
          <Button
            block
            loading={pending}
            onClick={() => open && onConfirm()} // a second tap while the sheet slides out
            data-testid="submit-sheet-confirm"
          >
            {again ? t('submitAgain') : t('submit')}
          </Button>
          <Button variant="ghost" block disabled={pending} onClick={onClose}>
            {tUi('cancel')}
          </Button>
        </>
      }
      data-testid="submit-sheet"
    >
      <p className="text-body text-muted">{t('usuallyReviewed', { n: REVIEW_TURNAROUND_FALLBACK_DAYS })}</p>
      {children}
    </Sheet>
  )
}
