'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { forgetTrip, isBackFromTrip } from '../google-trip'

/** `?auth_error=` of `/go`, set by `/auth/callback` and by `startLaunchGoogle` (docs/04 §3.6) */
export type AuthError = 'other_browser' | 'google'

type AuthNoticeProps = {
  slug: string
  error: AuthError | null
  /** «Начать заново»: the form below is empty, on to it */
  onRestart: () => void
  /** «Открыть в браузере» */
  onOpenInBrowser: () => void
}

/** Why the visitor stands here again: Google has not brought them in, or the browser came back from it by itself. */
export function AuthNotice({ slug, error, onRestart, onOpenInBrowser }: AuthNoticeProps) {
  const t = useTranslations('launch.go')
  const inapp = useTranslations('launch.inapp')
  const back = useSyncExternalStore(comeBack, isBack, () => false)
  useEffect(() => {
    if (error) forgetTrip() // said once
  }, [error])

  if (error === 'other_browser')
    return (
      <Notice
        tone="info"
        live="alert"
        action={
          <Button
            variant="white"
            size="md"
            href={`/go/${slug}`}
            replace
            scroll={false}
            prefetch={false}
            onClick={onRestart}
          >
            {t('restart')}
          </Button>
        }
        data-testid="go-auth-notice"
        data-reason="other_browser"
      >
        {t('otherBrowser')}
      </Notice>
    )
  if (error || back)
    return (
      <Notice
        tone="danger"
        live="alert"
        action={
          <Button variant="white" size="md" onClick={onOpenInBrowser}>
            {inapp('reopen')}
          </Button>
        }
        data-testid="go-auth-notice"
        data-reason="google"
      >
        {t('googleFailed')}
      </Notice>
    )
  return null
}

// Looked up when the page opens, and when the browser shows it again as it was left. Not in between: the form has just gone
// to Google then, and nobody is back.
let backNow = false
const isBack = () => backNow
function comeBack(tell: () => void) {
  const look = () => {
    backNow = isBackFromTrip()
    tell()
  }
  const shown = (event: PageTransitionEvent) => {
    if (event.persisted) look()
  }
  look()
  window.addEventListener('pageshow', shown)
  return () => window.removeEventListener('pageshow', shown)
}
