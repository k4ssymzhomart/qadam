'use client'
import { useTranslations } from 'next-intl'
import { useToast } from '@/components/ui/toast'

export type SharedWork = {
  title: string
  /** The showcase when everybody may read the work, its page in the app otherwise */
  shareHref: string
}

/** Passes the address of a work on: a phone asks where to, elsewhere it goes to the clipboard. */
export function useShareWork({ title, shareHref }: SharedWork) {
  const t = useTranslations('projects')
  const tErrors = useTranslations('errors')
  const toast = useToast()
  return async () => {
    const url = window.location.origin + shareHref
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title, url })
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return // closed without choosing
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.show({ message: t('shareCopied') })
    } catch {
      toast.show({ message: tErrors('generic'), tone: 'error' })
    }
  }
}
