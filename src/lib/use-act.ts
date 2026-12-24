'use client'
import { useToast } from '@/components/ui/toast'
import { useMessage } from '@/i18n/use-message'
import type { ActionResult, AppError } from './errors'
import { useRun } from './use-run'

type Outcome<T> = {
  /** A toast after success */
  done?: string
  onOk?: (data: T) => void
  /** Return true when the form shows the message itself; otherwise it becomes a toast */
  onError?: (error: AppError, text: string) => boolean | void
}

/** `useRun` for the usual case: one Server Action, then a toast or an error in the reader's language. */
export function useAct() {
  const [pending, run] = useRun()
  const toast = useToast()
  const message = useMessage()

  const act = <T>(action: () => Promise<ActionResult<T>>, { done, onOk, onError }: Outcome<T> = {}): Promise<void> =>
    run(async () => {
      const result = await action()
      if (result.ok) {
        onOk?.(result.data)
        if (done) toast.show({ message: done })
        return
      }
      const text = message(result.error.key)
      if (!onError?.(result.error, text)) toast.show({ message: text, tone: 'error' })
    })
  return [pending, act] as const
}
