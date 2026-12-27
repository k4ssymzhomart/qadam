'use client'
import { Button, type ButtonSize, type ButtonVariant } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import type { ArtName } from '@/config/art'
import type { ActionResult } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'

type ActionButtonProps = {
  label: string
  /** A Server Action with its input bound: `verifyStudent.bind(null, { … })` */
  action: () => Promise<ActionResult>
  /** The toast after success */
  done: string
  /** Asks first; without it the action runs on the tap */
  confirm?: { art: ArtName; title: string; body: string; label?: string; guarded?: boolean }
  variant?: ButtonVariant
  size?: ButtonSize
  onDone?: () => void
  className?: string
  'data-testid'?: string
}

/** One decision about one row. */
export function ActionButton({
  label,
  action,
  done,
  confirm,
  variant = 'ghost',
  size = 'sm',
  onDone,
  className,
  ...rest
}: ActionButtonProps) {
  // Mounted while it is open only: a list has one of these per row
  const { value: asking, show, close, sheet } = useSheet<true>()
  const [pending, act] = useAct()
  const run = () =>
    act(action, {
      done,
      onOk: () => {
        close()
        onDone?.()
      },
      // Somebody else was first: the row goes, and the question with it. Said on the page, the message stays
      onError: ({ key }) => {
        if (key === 'admin.alreadyDecided') close()
      },
    })
  return (
    <>
      <Button
        variant={variant}
        size={size}
        loading={pending && !confirm}
        className={className}
        onClick={() => (confirm ? show(true) : void run())}
        {...rest}
      >
        {label}
      </Button>
      {confirm && asking && (
        <ConfirmSheet
          {...sheet}
          art={confirm.art}
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.label ?? label}
          guarded={confirm.guarded}
          onConfirm={run}
        />
      )}
    </>
  )
}
