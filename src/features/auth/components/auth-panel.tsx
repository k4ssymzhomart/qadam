'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { GoogleButton } from '@/components/ui/google-button'
import { Notice } from '@/components/ui/notice'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { TextField } from '@/components/ui/text-field'
import { TextLink } from '@/components/ui/text-link'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { brand } from '@/config/brand'
import { useInApp } from '@/features/launch/use-in-app'
import { useMessage } from '@/i18n/use-message'
import { isSelfServiceRole, selfServiceRoles, type SelfServiceRole } from '@/lib/auth/routes'
import type { AppError } from '@/lib/errors'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useRun } from '@/lib/use-run'
import { resendConfirmation, sendEmailCode, signInWithPassword, startGoogle } from '../actions'
import { rememberMethod, saveSegment } from '../device'
import { EmailField } from './email-field'
import { InAppSheet } from './in-app-sheet'
import type { SentEmail } from './use-email-code'
import { useSegment } from './use-segment'

type AuthPanelProps = {
  /** `portal`: with the role segment (docs/02 §7.1) · `auth`: `/login`, where the account knows its role */
  variant: 'portal' | 'auth'
  next?: string
  role?: SelfServiceRole
  /** Kept by the screen: this panel leaves the page for the code step and the reset form, the address stays. */
  email: string
  onEmailChange: (email: string) => void
  /** Back from the code step: the address is what the person came to change. */
  focusEmail?: boolean
  onCodeSent: (email: string, kind: SentEmail['kind']) => void
  onForgot: () => void
}

/** Sign-in (docs/01 §4.10): Google → email code → password. One panel for new and known people (C10). */
export function AuthPanel({
  variant,
  next,
  role: roleHint,
  email,
  onEmailChange,
  focusEmail,
  onCodeSent,
  onForgot,
}: AuthPanelProps) {
  const t = useTranslations('auth')
  const tPortal = useTranslations('portal')
  const tRole = useTranslations('common.role')
  const message = useMessage()
  const online = useOnline()
  const portal = variant === 'portal'
  const ids = portal
    ? { mode: 'portal-password-toggle', signup: 'portal-signup' }
    : { mode: 'auth-with-password', signup: 'auth-signup-link' }

  const stored = useSegment()
  const [picked, setPicked] = useState<SelfServiceRole | null>(null)
  const role = portal ? (picked ?? stored) : roleHint
  const [mode, setMode] = useState<'code' | 'password'>('code')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<AppError | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const emailField = useRef<HTMLInputElement>(null)
  const { arm, disarm } = useFocusInvalid(panel)

  const [toGoogle, runGoogle] = useRun()
  const [submitting, runSubmit] = useRun()
  const [resending, runResend] = useRun()
  const inApp = useInApp()
  const noGoogle = inApp?.blocksGoogle ?? false
  const [sheetClosed, setSheetClosed] = useState(false)

  const offline = !online || undefined
  const address = email.trim().toLowerCase()

  const google = () =>
    runGoogle(async () => {
      rememberMethod('google')
      const form = new FormData()
      if (next) form.set('next', next)
      if (role) form.set('role', role)
      await startGoogle(form)
    })
  const submit = () => {
    setError(null)
    runSubmit(async () => {
      rememberMethod(mode === 'code' ? 'email_code' : 'password')
      if (mode === 'code') {
        const result = await sendEmailCode({ email, next, role })
        return result.ok ? onCodeSent(address, 'code') : setError(result.error)
      }
      const result = await signInWithPassword({ email, password, next, role })
      if (!result.ok) setError(result.error)
    })
  }
  const resend = () =>
    runResend(async () => {
      const result = await resendConfirmation({ email, next, role })
      return result.ok ? onCodeSent(address, 'signup') : setError(result.error)
    })

  const submitVariant = noGoogle ? 'ink' : 'soft'
  return (
    <div ref={panel} className="flex flex-col gap-6">
      {portal && (
        <fieldset className="flex flex-col gap-3">
          <legend>
            <VisuallyHidden>{tPortal('roleLegend')}</VisuallyHidden>
          </legend>
          <SegmentedControl
            semantics="radio"
            name="portal-role"
            value={role ?? 'student'}
            onChange={(value) => {
              if (!isSelfServiceRole(value)) return
              setPicked(value)
              saveSegment(value)
            }}
            options={selfServiceRoles.map((r) => ({ value: r, label: tRole(r), testId: `portal-role-${r}` }))}
          />
          {role === 'teacher' && (
            <p data-testid="portal-helper" className="flex items-center gap-2 text-small text-muted">
              <Art name="shield" size={24} />
              {tPortal('teacherHelper')}
            </p>
          )}
          {role === 'committee' && (
            <div className="flex flex-wrap items-center gap-x-2">
              <p data-testid="portal-helper" className="flex items-center gap-2 text-small text-muted">
                <Art name="key" size={24} />
                {tPortal('committeeHelper', { brand: brand.name })}
              </p>
              <TextLink href="/signup?role=committee" data-testid="portal-have-code">
                {tPortal('haveCode')}
              </TextLink>
            </div>
          )}
        </fieldset>
      )}

      {error && error.field !== 'email' && (
        <Notice
          tone="danger"
          live="alert"
          data-testid={`${variant}-error`}
          action={
            error.key === 'auth.errors.email_not_confirmed' && (
              <Button variant="soft" size="md" loading={resending} onClick={resend}>
                {t('resend')}
              </Button>
            )
          }
        >
          {message(error.key, { email: address })}
        </Notice>
      )}

      {!noGoogle && (
        <>
          <GoogleButton
            label={t('google')}
            loading={toGoogle}
            data-testid={`${variant}-google`}
            aria-disabled={offline}
            onClick={google}
          />
          <div className="flex items-center gap-3 text-small text-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            {t('orEmail')}
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      <form
        method="post" // sent before the page has hydrated, a GET would put the address into the URL
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          arm()
          submit()
        }}
        onInput={disarm}
      >
        <EmailField
          ref={emailField}
          autoFocus={focusEmail}
          value={email}
          onChange={onEmailChange}
          error={error?.field === 'email' ? message(error.key) : undefined}
          data-testid={`${variant}-email`}
        />
        {mode === 'password' && (
          <TextField
            label={t('password')}
            type="password"
            name="password"
            autoComplete="current-password"
            enterKeyHint="go"
            autoFocus // it replaces the button that was pressed
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            data-testid={`${variant}-password`}
          />
        )}
        <Button
          type="submit"
          variant={submitVariant}
          block
          loading={submitting}
          aria-disabled={offline}
          data-testid={mode === 'code' ? `${variant}-get-code` : `${variant}-sign-in`}
        >
          {t(mode === 'code' ? 'getCode' : 'signIn')}
        </Button>
        {mode === 'code' ? (
          <Button variant="ghost" onClick={() => setMode('password')} data-testid={ids.mode} className="self-center">
            {t('withPassword')}
          </Button>
        ) : (
          <div className="flex flex-wrap justify-center gap-x-2">
            <Button variant="ghost" onClick={onForgot} data-testid={`${variant}-forgot`}>
              {t('forgot')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setMode('code')
                emailField.current?.focus()
              }}
              data-testid={`${variant}-with-code`}
            >
              {t('getCode')}
            </Button>
          </div>
        )}
      </form>

      <div className="flex flex-col gap-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-body">{t('noAccount')}</span>
          <Button href={role ? `/signup?role=${role}` : '/signup'} variant="soft" size="md" data-testid={ids.signup}>
            {t('signUp')}
          </Button>
        </div>
        {portal && (
          <TextLink href="/explore" data-testid="portal-guest" className="self-center">
            {t('guest')}
          </TextLink>
        )}
      </div>

      {inApp && noGoogle && <InAppSheet status={inApp} open={!sheetClosed} onClose={() => setSheetClosed(true)} />}
    </div>
  )
}
