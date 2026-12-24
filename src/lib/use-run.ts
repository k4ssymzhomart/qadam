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

  const run = (action: () => Promise<void>, { onRedirect }: { onRedirect?: () => void } = {}) => {
    if (!online) return toast.show({ message: t('offlineAction') })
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
      }
    })
  }
  return [pending, run] as const
}
