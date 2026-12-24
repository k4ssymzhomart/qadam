'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { useMessage } from '@/i18n/use-message'
import { useRun } from '@/lib/use-run'
import { resendConfirmation, sendEmailCode, verifyEmailCode } from '../actions'
import { maskEmail } from '../email'
import { otpErrorKey } from '../otp'

const RESEND_AFTER_MS = 60_000

/** An email on its way. `signup` = the confirmation of a password account, `code` = a sign-in code. */
export type SentEmail = { email: string; kind: 'code' | 'signup' }
type Options = { sent: SentEmail; next?: string; role?: string; onChangeEmail: () => void }

/** The code step (P2-S3), in parts: the portal shows it in its panel, `/login` and `/signup` as a full step. */
export function useEmailCode({ sent, next, role, onChangeEmail }: Options) {
  const t = useTranslations('auth')
  const message = useMessage()
  const [sentAt, setSentAt] = useState(() => Date.now()) // the step opens as the email leaves
  const [now, setNow] = useState(sentAt)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [verifying, runVerify] = useRun()
  const [resending, runResend] = useRun()

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const wait = Math.max(0, Math.ceil((sentAt + RESEND_AFTER_MS - now) / 1000))

  const submit = (token = code) => {
    if (token.length < 6) return setError(t('wrongCode'))
    setError(undefined)
    runVerify(async () => {
      const result = await verifyEmailCode({ email: sent.email, token, next, role })
      if (!result.ok) setError(message(otpErrorKey(result.error.key.replace('auth.errors.', ''), sentAt)))
    })
  }
  const resend = () => {
    if (wait > 0) return
    runResend(async () => {
      const send = sent.kind === 'signup' ? resendConfirmation : sendEmailCode
      const result = await send({ email: sent.email, next, role })
      if (!result.ok) return setError(message(result.error.key))
      setError(undefined)
      setCode('')
      setSentAt(Date.now())
      setNow(Date.now())
    })
  }

  return {
    title: t('codeTitle'),
    body: t('codeBody', { email: maskEmail(sent.email) }),
    submit: () => submit(),
    field: (
      <div className="flex flex-col items-start gap-4">
        <CodeField
          mask="otp"
          label={t('code')}
          name="code"
          value={code}
          onValueChange={setCode}
          onComplete={submit}
          error={error}
          autoFocus
          className="w-full"
          data-testid="auth-code-field"
        />
        <p className="text-small text-muted">{t('checkSpam')}</p>
        <Button variant="ghost" className="-ml-4" onClick={onChangeEmail} data-testid="auth-change-email">
          {t('changeEmail')}
        </Button>
      </div>
    ),
    primary: (
      <Button type="submit" block loading={verifying} data-testid="auth-code-submit">
        {t('signIn')}
      </Button>
    ),
    secondary: (
      <Button
        variant="ghost"
        block
        loading={resending}
        aria-disabled={wait > 0 || undefined}
        onClick={resend}
        data-testid="auth-resend"
      >
        {wait > 0 ? t('resendIn', { s: wait }) : t('resend')}
      </Button>
    ),
  }
}
