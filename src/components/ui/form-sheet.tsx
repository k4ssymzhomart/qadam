'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef, type ReactNode } from 'react'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { Button } from './button'
import { Sheet, type SheetProps } from './sheet'

type FormSheetProps = Omit<SheetProps, 'footer' | 'children'> & {
  submitLabel: string
  onSubmit: () => unknown
  pending?: boolean
  submitTestId?: string
  children: ReactNode
}

/**
 * A `Sheet` around one form: the ink button submits it, also with Enter; «Отмена» closes it (docs/02 §5.4.1). After a
 * refusal the focus goes to the first invalid field. It cannot be closed while it saves, so the answer always finds it.
 */
export function FormSheet({
  submitLabel,
  onSubmit,
  pending = false,
  submitTestId,
  dismissible = true,
  children,
  ...sheet
}: FormSheetProps) {
  const t = useTranslations('ui')
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)
  return (
    <Sheet
      {...sheet}
      dismissible={dismissible && !pending}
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
        ref={form}
        id={id}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (pending || !sheet.open) return // `open`: a second tap while the sheet slides out
          arm()
          void onSubmit()
        }}
        onInput={disarm}
      >
        {children}
      </form>
    </Sheet>
  )
}
