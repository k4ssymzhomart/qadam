'use client'
import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import type { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { confirmAttendance } from '../actions'
import type { AttendanceRowData } from '../types'

export type Confirmation = { issued: number; capped: number }

type ConfirmListSheetProps = SheetState & {
  initiativeId: string
  rows: readonly AttendanceRowData[]
  hoursAwarded: number
  act: ReturnType<typeof useAct>
  onConfirmed: (result: Confirmation) => void
}

/** The rows that a confirmation would book now. */
export const toConfirm = (rows: readonly AttendanceRowData[]) =>
  rows.filter((row) => row.status === 'attended' && !row.confirmed)

/** «Подтвердить список?» (P3-S17): says who gets what before anything is final. */
export function ConfirmListSheet({
  initiativeId,
  rows,
  hoursAwarded,
  act: [pending, act],
  onConfirmed,
  ...sheet
}: ConfirmListSheetProps) {
  const t = useTranslations('attendance')
  const tUi = useTranslations('ui')
  const locale = useLocale()
  const present = toConfirm(rows)
  const changed = present.filter((row) => row.hoursChanged).length
  const values = { n: present.length, m: rows.filter((row) => row.status === 'registered').length }
  const h = locale === 'en' ? `${hoursAwarded}` : `${hoursAwarded}`.replace('.', ',')

  const confirm = () => {
    if (pending || !sheet.open) return // a second tap while the sheet slides out
    void act(() => confirmAttendance({ initiativeId }), {
      onOk: (result) => {
        onConfirmed(result)
        sheet.onClose()
      },
    })
  }
  return (
    <Sheet
      {...sheet}
      art="clipboard"
      title={t('board.confirmTitle')}
      description={hoursAwarded > 0 ? t('board.confirmBody', { ...values, h }) : t('board.confirmBodyNoHours', values)}
      dismissible={!pending}
      footer={
        <>
          <Button size="lg" block loading={pending} onClick={confirm} data-testid="attendance-confirm-submit">
            {t('board.confirmSubmit')}
          </Button>
          <Button variant="ghost" block disabled={pending} onClick={sheet.onClose}>
            {tUi('cancel')}
          </Button>
        </>
      }
      data-testid="attendance-confirm-sheet"
    >
      {changed > 0 && <p className="text-body-strong">{t('hoursChanged', { n: changed })}</p>}
    </Sheet>
  )
}
