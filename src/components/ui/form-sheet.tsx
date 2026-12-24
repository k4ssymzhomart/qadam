'use client'
import { useTranslations } from 'next-intl'
import { useId, type ReactNode } from 'react'
import { Button } from './button'
import { Sheet, type SheetProps } from './sheet'

type FormSheetProps = Omit<SheetProps, 'footer' | 'children'> & {
  submitLabel: string
  onSubmit: () => unknown
  pending?: boolean
  submitTestId?: string
  children: ReactNode
}

/** A `Sheet` around one form: the ink button submits it, also with Enter; «Отмена» closes it (docs/02 §5.4.1). */
export function FormSheet({ submitLabel, onSubmit, pending, submitTestId, children, ...sheet }: FormSheetProps) {
  const t = useTranslations('ui')
  const id = useId()
  return (
    <Sheet
      {...sheet}
      footer={
        <>
          <Button type="submit" form={id} block loading={pending} data-testid={submitTestId}>
            {submitLabel}
          </Button>
          <Button variant="ghost" block disabled={pending} onClick={sheet.onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!pending) void onSubmit()
        }}
      >
        {children}
      </form>
    </Sheet>
  )
}
