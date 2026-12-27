'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { Sheet } from '@/components/ui/sheet'
import { useFocusInvalid } from '@/lib/use-focus-invalid'

type ManualEntrySheetProps = {
  open: boolean
  onClose: () => void
  /** Kept outside: a code that was not found is still there to be corrected */
  code: string
  onCodeChange: (code: string) => void
  /** An answer is on its way: nothing else can be asked, and nothing closed */
  busy: boolean
  /** «Проверяем…», when it takes a moment */
  progress: ReactNode
  onSubmit: (code: string) => void
}

const WHOLE = 'XXXX-XXXX'.length

/** «Ввести код вручную»: the eight characters under the QR, for a phone without a camera or a cracked screen (P6-S16). */
export function ManualEntrySheet({
  open,
  onClose,
  code,
  onCodeChange,
  busy,
  progress,
  onSubmit,
}: ManualEntrySheetProps) {
  const t = useTranslations('launch.scan')
  const formId = useId()
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)
  const [short, setShort] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (code.length === WHOLE) return onSubmit(code)
    setShort(true)
    arm()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissible={!busy}
      title={t('manualTitle')}
      footer={
        <>
          <Button type="submit" form={formId} block loading={busy} data-testid="scan-manual-submit">
            {t('manualSubmit')}
          </Button>
          <Button variant="ghost" block disabled={busy} onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
      data-testid="scan-manual-sheet"
    >
      <form ref={form} id={formId} noValidate onSubmit={submit} className="flex flex-col gap-2">
        <CodeField
          mask="coupon"
          label={t('manualTitle')}
          hint={t('manualHint')}
          error={short ? t('manualShort') : undefined}
          value={code}
          onValueChange={(next) => {
            setShort(false)
            disarm()
            onCodeChange(next)
          }}
          data-testid="scan-manual-input"
        />
        <Progress>{progress}</Progress>
      </form>
    </Sheet>
  )
}

/** Always there, so that a screen reader hears what appears in it */
export function Progress({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-label" data-testid={children ? 'scan-checking' : undefined}>
      {children}
    </p>
  )
}
