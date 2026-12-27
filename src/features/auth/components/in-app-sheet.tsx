'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { chromeIntentUrl, type InAppStatus } from '@/features/launch/inapp'

type InAppSheetProps = {
  status: InAppStatus
  open: boolean
  onClose: () => void
  /** `/go` (docs/04 §3.6) has its own words and address, the steps on Android too, and no email code to offer. */
  launch?: {
    /** Without what the address of this visit adds to it */
    path: string
    title: string
    body: string
    openChrome: string
    steps: string
    copy: string
    copied: string
    /** Stays under the steps, so that the address can be selected or typed */
    notCopied: (url: string) => string
  }
}

/** «Откройте страницу в браузере» (US-AUTH-11): Google refuses sign-in inside Instagram, TikTok and the like. */
export function InAppSheet({ status, open, onClose, launch }: InAppSheetProps) {
  const t = useTranslations('auth')
  const tUi = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const toast = useToast()
  const [notCopied, setNotCopied] = useState('')
  const words = launch ?? {
    title: t('inappTitle'),
    body: t('inappBody', { app: status.app ?? t('inappAppFallback') }),
    openChrome: t('openChrome'),
    steps: t('iosSteps'),
    copy: t('copyLink'),
    copied: tUi('copied'),
  }
  const address = () => (launch ? window.location.origin + launch.path : window.location.href)
  const copy = async () => {
    setNotCopied('')
    try {
      await navigator.clipboard.writeText(address())
      toast.show({ message: words.copied })
    } catch {
      if (launch) setNotCopied(launch.notCopied(address()))
      else toast.show({ message: tErrors('generic'), tone: 'error' })
    }
  }
  const android = status.os === 'android'
  return (
    <Sheet
      open={open}
      onClose={onClose}
      art="door"
      title={words.title}
      description={words.body}
      data-testid={launch ? 'go-inapp-sheet' : 'inapp-sheet'}
      footer={
        <>
          {android && (
            <Button block onClick={() => window.location.assign(chromeIntentUrl(address()))}>
              {words.openChrome}
            </Button>
          )}
          <Button variant="soft" size="lg" block onClick={() => void copy()}>
            {words.copy}
          </Button>
          {!launch && (
            <Button variant="ghost" block onClick={onClose} data-testid="inapp-code-here">
              {t('codeHere')}
            </Button>
          )}
        </>
      }
    >
      {(launch || !android) && <p className="rounded-option bg-mist p-4 text-body">{words.steps}</p>}
      {notCopied && (
        <p role="alert" className="mt-4 text-body wrap-anywhere">
          {notCopied}
        </p>
      )}
    </Sheet>
  )
}
