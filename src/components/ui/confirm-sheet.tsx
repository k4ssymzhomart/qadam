'use client'

import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import type { ArtName } from '@/config/art'
import { Button } from './button'
import { Sheet, type SheetProps } from './sheet'

type ConfirmSheetProps = Omit<SheetProps, 'art' | 'title' | 'description' | 'children' | 'footer' | 'size'> & {
  art: ArtName
  /** A question (docs/02 §8.7 confirmation pattern). */
  title: ReactNode
  /** The honest consequence; irreversible actions say so. */
  body: ReactNode
  /** An explicit verb and its object, never a bare OK. */
  confirmLabel: string
  /** May return a promise: the primary shows loading until it settles. Close the sheet from here on success. */
  onConfirm: () => unknown
  /** Defaults to `ui.cancel`. */
  cancelLabel?: string
  /** The ghost's own action (e.g. leave a flow without saving, docs/02 §6.2 item 5); defaults to `onClose`. */
  onCancel?: () => void
  /** Where the phase prompt names the button; `confirm-sheet-confirm` everywhere else */
  confirmTestId?: string
}

/** Confirmation preset of `Sheet` (docs/02 §5.4.3): the primary stays ink, also for destructive actions. */
export function ConfirmSheet({
  art,
  title,
  body,
  confirmLabel,
  onConfirm,
  cancelLabel,
  onCancel,
  confirmTestId = 'confirm-sheet-confirm',
  onClose,
  dismissible = true,
  ...rest
}: ConfirmSheetProps) {
  const t = useTranslations('ui')
  const [pending, setPending] = useState(false)

  async function confirm() {
    if (pending || !rest.open) return // a second tap while the sheet slides out
    setPending(true)
    try {
      await onConfirm()
    } finally {
      setPending(false)
    }
  }

  return (
    <Sheet
      {...rest}
      onClose={onClose}
      art={art}
      title={title}
      description={body}
      dismissible={dismissible && !pending}
      footer={
        <>
          <Button size="lg" block loading={pending} onClick={() => void confirm()} data-testid={confirmTestId}>
            {confirmLabel}
          </Button>
          <Button
            variant="ghost"
            block
            disabled={pending}
            onClick={onCancel ?? onClose}
            data-testid="confirm-sheet-cancel"
          >
            {cancelLabel ?? t('cancel')}
          </Button>
        </>
      }
    />
  )
}
