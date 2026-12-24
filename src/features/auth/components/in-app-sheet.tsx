'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { chromeIntentUrl, type InAppStatus } from '@/features/launch/inapp'

type InAppSheetProps = { status: InAppStatus; open: boolean; onClose: () => void }

/** «Откройте страницу в браузере» (US-AUTH-11): Google refuses sign-in inside Instagram, TikTok and the like. */
export function InAppSheet({ status, open, onClose }: InAppSheetProps) {
  const t = useTranslations('auth')
  const tUi = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.show({ message: tUi('copied') })
    } catch {
      toast.show({ message: tErrors('generic'), tone: 'error' })
    }
  }
  const android = status.os === 'android'
  return (
    <Sheet
      open={open}
      onClose={onClose}
      art="door"
      title={t('inappTitle')}
      description={t('inappBody', { app: status.app ?? t('inappAppFallback') })}
      data-testid="inapp-sheet"
      footer={
        <>
          {android && (
            <Button block onClick={() => window.location.assign(chromeIntentUrl(window.location.href))}>
              {t('openChrome')}
            </Button>
          )}
          <Button variant="soft" size="lg" block onClick={() => void copy()}>
            {t('copyLink')}
          </Button>
          <Button variant="ghost" block onClick={onClose} data-testid="inapp-code-here">
            {t('codeHere')}
          </Button>
        </>
      }
    >
      {!android && <p className="rounded-option bg-mist p-4 text-body">{t('iosSteps')}</p>}
    </Sheet>
  )
}
