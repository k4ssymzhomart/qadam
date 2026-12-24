'use client'
import { unstable_rethrow } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useTransition } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { useToast } from '@/components/ui/toast'

/**
 * Runs Server Actions from an event handler: `[pending, run]`. Offline or on a lost connection the page stays and a
 * toast explains; a redirect from the action still navigates, after `onRedirect` (e.g. clearing a saved draft).
 */
export function useRun() {
  const [pending, start] = useTransition()
  const online = useOnline()
  const toast = useToast()
  const t = useTranslations('ui')
  const tErrors = useTranslations('errors')

  /** Resolves when the action has settled, also after a failure, so a `ConfirmSheet` can show its loading state. */
  const run = (action: () => Promise<void>, { onRedirect }: { onRedirect?: () => void } = {}): Promise<void> => {
    if (!online) {
      toast.show({ message: t('offlineAction') })
      return Promise.resolve()
    }
    return new Promise((settled) =>
      start(async () => {
        try {
          await action()
        } catch (error) {
          try {
            unstable_rethrow(error)
          } catch (navigation) {
            onRedirect?.()
            throw navigation
          }
          toast.show({ message: tErrors('generic'), tone: 'error' })
        } finally {
          settled()
        }
      }),
    )
  }
  return [pending, run] as const
}
