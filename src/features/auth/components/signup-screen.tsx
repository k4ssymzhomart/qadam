'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useState, type ReactNode } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { FocusedStep } from '@/components/shell/focused-step'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { GoogleButton } from '@/components/ui/google-button'
import { Notice } from '@/components/ui/notice'
import { OptionRow } from '@/components/ui/option-row'
import { TextField } from '@/components/ui/text-field'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import { useInApp } from '@/features/launch/use-in-app'
import { useMessage } from '@/i18n/use-message'
import { selfServiceRoles, type SelfServiceRole } from '@/lib/auth/routes'
import type { AppError } from '@/lib/errors'
import { useRun } from '@/lib/use-run'
import { sendEmailCode, signUpWithPassword, startGoogle } from '../actions'
import { forgetLastPerson, readInvite, rememberMethod, rememberNext, rememberSource, saveInvite } from '../device'
import { InviteCode } from '../schemas'
import { CodeStep } from './code-step'
import { EmailField } from './email-field'
import { InAppSheet } from './in-app-sheet'
import { useSentEmail } from './use-email-code'
import { useSegment } from './use-segment'

const ROLE_ART: Record<SelfServiceRole, ArtName> = {
  student: 'gradcap',
  teacher: 'clipboard',
  committee: 'search-speech',
}

/** «Регистрация · Кто вы?»: shown when no link or segment chose the role. */
export function SignupRole() {
  const t = useTranslations('auth')
  const tOnb = useTranslations('onboarding')
  const tRole = useTranslations('common.role')
  const router = useRouter()
  const stored = useSegment()
  const [picked, setPicked] = useState<SelfServiceRole | null>(null)
  const chosen = picked ?? stored
  useEffect(forgetLastPerson, [])
  return (
    <FocusedStep
      step="role"
      art="nametag"
      flow={t('signUpTitle')}
      back="/"
      title={t('signUpTitle')}
      // what the page shows: React has not heard a tap from before the hydration, nor what Back has restored
      onSubmit={(answers) => router.push(`/signup?role=${answers.get('role') ?? chosen}`)}
      method="get" // the same address, also before the page has hydrated
      primary={
        <Button type="submit" block data-testid="signup-next">
          {tOnb('next')}
        </Button>
      }
      data-testid="signup-role"
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-body text-muted">{tOnb('role')}</legend>
        {selfServiceRoles.map((role) => (
          <OptionRow
            key={role}
            type="radio"
            name="role"
            inputValue={role}
            label={tRole(role)}
            art={ROLE_ART[role]}
            checked={chosen === role}
            onChange={() => setPicked(role)}
            data-testid={`signup-role-${role}`}
          />
        ))}
      </fieldset>
    </FocusedStep>
  )
}

type View = 'invite' | 'options' | 'email' | 'password' | 'checkEmail'

type SignupScreenProps = { role: SelfServiceRole; showcase: boolean; next?: string }

export function SignupScreen({ role, showcase, next }: SignupScreenProps) {
  const t = useTranslations('auth')
  const tOnb = useTranslations('onboarding')
  const message = useMessage()
  const online = useOnline()
  const [view, setView] = useState<View>(role === 'committee' ? 'invite' : 'options')
  const { sent, returned, openCode, changeEmail } = useSentEmail()
  const [invite, setInvite] = useState('')
  const [inviteError, setInviteError] = useState<string>()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  /** Sent with «Создать аккаунт»; the code step hands it over once the address is proven (actions.ts) */
  const [chosen, setChosen] = useState<{ email: string; password: string }>()
  const [maskedEmail, setMaskedEmail] = useState('')
  const [error, setError] = useState<AppError | null>(null)
  const [toGoogle, runGoogle] = useRun()
  const [pending, run] = useRun()
  const inApp = useInApp()
  const noGoogle = inApp?.blocksGoogle ?? false
  const [sheetClosed, setSheetClosed] = useState(false)

  useEffect(() => {
    forgetLastPerson()
    if (role === 'committee') rememberSource('invite')
    else if (showcase) rememberSource('showcase')
    if (next) rememberNext(next)
  }, [role, showcase, next])

  const open = (to: View) => {
    setError(null)
    setView(to)
  }
  if (sent)
    return (
      <CodeStep
        sent={sent}
        password={chosen?.email === sent.email ? chosen.password : undefined}
        role={role}
        onChangeEmail={() => {
          changeEmail()
          open(sent.kind === 'signup' ? 'password' : 'email')
        }}
      />
    )

  const address = email.trim().toLowerCase()
  const fieldError = (field: string) => (error?.field === field ? message(error.key) : undefined)
  const emailField = (
    <EmailField
      value={email}
      onChange={setEmail}
      error={fieldError('email')}
      autoFocus={returned}
      data-testid="auth-email"
    />
  )
  const failure = error && !error.field && (
    <Notice tone="danger" live="alert" data-testid="auth-error">
      {message(error.key)}
    </Notice>
  )
  const step = (props: Omit<Parameters<typeof FocusedStep>[0], 'step' | 'flow'>) => (
    <FocusedStep step={view} flow={t('signUpTitle')} data-testid={`signup-${view}`} {...props} />
  )

  if (view === 'invite')
    return step({
      art: 'search-speech',
      back: '/signup',
      title: tOnb('committee.code'),
      onSubmit: () => {
        const code = InviteCode.safeParse(invite || readInvite())
        if (!code.success) return setInviteError(tOnb('committee.codeInvalid', { brand: brand.name }))
        setInviteError(undefined)
        saveInvite(code.data)
        open('options')
      },
      primary: (
        <Button type="submit" block data-testid="signup-next">
          {tOnb('next')}
        </Button>
      ),
      children: (
        <CodeField
          mask="invite"
          label={tOnb('committee.code')}
          value={invite}
          onValueChange={setInvite}
          error={inviteError}
          data-testid="signup-invite-code"
        />
      ),
    })

  if (view === 'email')
    return step({
      art: 'envelope',
      back: () => open('options'),
      progress: { total: 2, current: 1 },
      title: t('email'),
      onSubmit: () => {
        setError(null)
        run(async () => {
          rememberMethod('email_code')
          const result = await sendEmailCode({ email, role })
          if (result.ok) openCode(address, 'code')
          else setError(result.error)
        })
      },
      primary: (
        <Button type="submit" block loading={pending} data-testid="auth-get-code">
          {t('getCode')}
        </Button>
      ),
      children: (
        <>
          {failure}
          {emailField}
        </>
      ),
    })

  if (view === 'password')
    return step({
      art: 'lock',
      back: () => open('options'),
      title: t('signUpWithPassword'),
      onSubmit: () => {
        setError(null)
        run(async () => {
          rememberMethod('password')
          const result = await signUpWithPassword({ email, password, role })
          if (!result.ok) return setError(result.error)
          setChosen({ email: address, password })
          setPassword('')
          setMaskedEmail(result.data.maskedEmail)
          setView('checkEmail')
        })
      },
      primary: (
        <Button type="submit" block loading={pending} data-testid="auth-create-account">
          {t('createAccount')}
        </Button>
      ),
      children: (
        <>
          {failure}
          {emailField}
          <TextField
            label={t('password')}
            type="password"
            name="password"
            autoComplete="new-password"
            enterKeyHint="go"
            hint={t('passwordHint')}
            error={fieldError('password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            data-testid="auth-password"
          />
        </>
      ),
    })

  if (view === 'checkEmail')
    return step({
      art: 'envelope',
      back: () => open('password'),
      title: t('checkEmail'),
      body: t('checkEmailBody', { email: maskedEmail }),
      primary: (
        <Button block onClick={() => openCode(address, 'signup')} data-testid="auth-enter-code">
          {t('enterCodeFromEmail')}
        </Button>
      ),
      children: <p className="text-small text-muted">{t('checkSpam')}</p>,
    })

  const legal = (href: string) =>
    function LegalLink(chunks: ReactNode) {
      return (
        <Link href={href} className="underline underline-offset-4 hover:text-ink">
          {chunks}
        </Link>
      )
    }
  const offline = !online || undefined
  return step({
    art: ROLE_ART[role],
    back: role === 'committee' ? () => open('invite') : '/',
    title: t('signUpTitle'),
    children: (
      <div className="flex flex-col gap-4">
        {!noGoogle && (
          <GoogleButton
            label={t('google')}
            loading={toGoogle}
            aria-disabled={offline}
            data-testid="auth-google"
            onClick={() =>
              runGoogle(async () => {
                rememberMethod('google')
                const form = new FormData()
                form.set('role', role)
                await startGoogle(form)
              })
            }
          />
        )}
        <Button
          variant={noGoogle ? 'ink' : 'soft'}
          block
          aria-disabled={offline}
          onClick={() => open('email')}
          data-testid="auth-get-code"
        >
          {t('getCode')}
        </Button>
        <Button
          variant="ghost"
          className="self-center"
          onClick={() => open('password')}
          data-testid="auth-with-password"
        >
          {t('signUpWithPassword')}
        </Button>
        <p className="text-small text-muted">
          {t.rich('legal', { terms: legal('/terms'), privacy: legal('/privacy') })}
        </p>
        {inApp && noGoogle && <InAppSheet status={inApp} open={!sheetClosed} onClose={() => setSheetClosed(true)} />}
      </div>
    ),
  })
}
