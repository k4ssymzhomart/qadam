'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { clearOfflineCaches } from '@/components/pwa/offline-storage'
import { FocusedStep } from '@/components/shell/focused-step'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { useMessage } from '@/i18n/use-message'
import type { SelfServiceRole } from '@/lib/auth/routes'
import { authError } from '@/lib/errors'
import { useRun } from '@/lib/use-run'
import { requestPasswordReset, sendEmailCode } from '../actions'
import { handedOverEmail, handOverEmail, rememberMethod, rememberNext } from '../device'
import { Email } from '../schemas'
import { AuthPanel } from './auth-panel'
import { CodeStep } from './code-step'
import { EmailField } from './email-field'
import { useSentEmail } from './use-email-code'

type View = 'signIn' | 'reset' | 'resetSent' | 'expired'
type LoginScreenProps = { next?: string; role?: SelfServiceRole; errorCode?: string; reset?: boolean }

export function LoginScreen({ next, role, errorCode, reset }: LoginScreenProps) {
  const t = useTranslations('auth')
  const message = useMessage()
  const [view, setView] = useState<View>(errorCode === 'confirm_link' ? 'expired' : reset ? 'reset' : 'signIn')
  const { sent, returned, openCode, changeEmail } = useSentEmail()
  const [email, setEmail] = useState(handedOverEmail)
  const [emailError, setEmailError] = useState<string>()
  const [pending, run] = useRun()

  // Signed out here means the last person's device copies must go (US-PRIV-07). A launch visit keeps its campaign, and
  // the invite code just typed on /signup (it expires after 30 minutes) waits for onboarding.
  useEffect(() => {
    clearOfflineCaches({ keepPrefixes: ['qadam:go:', 'qadam:invite:'] })
    handOverEmail('') // taken
    if (next) rememberNext(next)
  }, [next])

  if (sent) return <CodeStep sent={sent} next={next} role={role} onChangeEmail={changeEmail} />

  const open = (to: View) => {
    setEmailError(undefined)
    setView(to)
  }
  const field = (
    <EmailField
      value={email}
      onChange={setEmail}
      error={emailError}
      autoFocus={view === 'expired' && returned}
      data-testid="auth-email"
    />
  )
  const withEmail = (action: (address: string) => Promise<void>) => () => {
    const address = Email.safeParse(email)
    if (!address.success) return setEmailError(t('errors.email_address_invalid'))
    setEmailError(undefined)
    run(() => action(address.data))
  }

  if (view === 'expired')
    return (
      <FocusedStep
        step={view}
        art="hourglass"
        flow={t('linkExpired')}
        back={() => open('signIn')}
        title={t('linkExpired')}
        body={t('linkExpiredBody')}
        onSubmit={withEmail(async (address) => {
          rememberMethod('email_code')
          const result = await sendEmailCode({ email: address, next, role })
          if (result.ok) openCode(address, 'code')
          else setEmailError(message(result.error.key))
        })}
        primary={
          <Button type="submit" block loading={pending} data-testid="auth-send-new">
            {t('sendNew')}
          </Button>
        }
        data-testid="auth-link-expired"
      >
        {field}
      </FocusedStep>
    )

  if (view === 'reset')
    return (
      <FocusedStep
        step={view}
        art="lock"
        flow={t('resetTitle')}
        back={() => open('signIn')}
        title={t('resetTitle')}
        body={t('resetBody')}
        onSubmit={withEmail(async (address) => {
          await requestPasswordReset({ email: address })
          setView('resetSent')
        })}
        primary={
          <Button type="submit" block loading={pending} data-testid="auth-send-link">
            {t('sendLink')}
          </Button>
        }
        data-testid="auth-reset"
      >
        {field}
      </FocusedStep>
    )

  if (view === 'resetSent')
    return (
      <FocusedStep
        step={view}
        art="envelope"
        flow={t('checkEmail')}
        back={() => open('reset')}
        title={t('checkEmail')}
        body={t('resetSent')}
        primary={
          <Button block onClick={() => open('signIn')}>
            {t('signIn')}
          </Button>
        }
        data-testid="auth-reset-sent"
      >
        <p className="text-small text-muted">{t('checkSpam')}</p>
      </FocusedStep>
    )

  const cancelled = errorCode === 'access_denied'
  return (
    <FocusedStep step={view} art="door" flow={t('signIn')} back="/" title={t('signIn')} data-testid="auth-login">
      {errorCode ? (
        <Notice tone={cancelled ? 'neutral' : 'danger'} live="alert" data-testid="auth-notice">
          {message(authError({ code: errorCode }).key)}
        </Notice>
      ) : (
        next && (
          <Notice tone="info" data-testid="auth-notice">
            {t('loginReason')}
          </Notice>
        )
      )}
      <Notice tone="info" className="hidden standalone:flex" data-testid="auth-installed-notice">
        {t('installedSignIn')}
      </Notice>
      <AuthPanel
        variant="auth"
        next={next}
        role={role}
        email={email}
        onEmailChange={setEmail}
        focusEmail={returned}
        onCodeSent={openCode}
        onForgot={() => open('reset')}
      />
    </FocusedStep>
  )
}
