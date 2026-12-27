'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { TEXT_LINK, TextLink } from '@/components/ui/text-link'
import { ScanTargetPicker } from '@/features/attendance/components/scan-target-picker'
import type { ScanTarget } from '@/features/attendance/types'
import { cn } from '@/lib/cn'

/** With very large text one Kazakh word is wider than a small phone */
const LONG_WORD = 'max-w-full wrap-anywhere'

/** «Отметить участников»: the buffet's coordinator also has an action to mark today (P6-S12). */
export function AttendanceLink({ targets }: { targets: readonly ScanTarget[] }) {
  const t = useTranslations()
  const [open, setOpen] = useState(false)
  const label = t('attendance.mark')
  if (targets.length === 1)
    return (
      <TextLink href={`/scan?initiative=${targets[0]!.id}`} className={LONG_WORD} data-testid="scan-attendance">
        {label}
      </TextLink>
    )
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn(TEXT_LINK, LONG_WORD, 'text-violet')}
        data-testid="scan-attendance"
      >
        {label}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('scan.pick')}
        footer={
          <Button variant="soft" block onClick={() => setOpen(false)}>
            {t('ui.close')}
          </Button>
        }
      >
        <ScanTargetPicker targets={targets} titled={false} />
      </Sheet>
    </>
  )
}
