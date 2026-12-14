'use client'
import { useTranslations } from 'next-intl'
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { GoogleButton } from '@/components/ui/google-button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { TextField } from '@/components/ui/text-field'
import { TextLink } from '@/components/ui/text-link'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { brand } from '@/config/brand'
import { PORTAL_ROLE_KEY } from '@/features/analytics/components/portal-viewed'

export type PortalRole = 'student' | 'teacher' | 'committee'
const ROLES: PortalRole[] = ['student', 'teacher', 'committee']
const isRole = (v: unknown): v is PortalRole => typeof v === 'string' && (ROLES as string[]).includes(v)

type AuthPanelProps = {
  /** P2 wires these (startGoogle and the email flows); in P1 each submit shows portal.soon. */
  onGoogle?: (role: PortalRole) => void | Promise<void>
  onEmailCode?: (email: string, role: PortalRole) => void | Promise<void>
  onPassword?: (email: string, password: string) => void | Promise<void>
}

// The last role picked on this device (docs/02 §7.1), read without a hydration mismatch.
const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}
const readStoredRole = (): PortalRole => {
  try {
    const v = localStorage.getItem(PORTAL_ROLE_KEY)
    return isRole(v) ? v : 'student'
  } catch {
    return 'student'
  }
}

/** The auth panel of the portal (docs/01 §4.10, docs/02 §7.1, P1 §6.2): Google → email code → password. */
export function AuthPanel({ onGoogle, onEmailCode, onPassword }: AuthPanelProps) {
  const t = useTranslations('auth')
  const tPortal = useTranslations('portal')
  const tRole = useTranslations('common.role')
  const toast = useToast()
  const online = useOnline()
  const stored = useSyncExternalStore(subscribe, readStoredRole, () => 'student' as PortalRole)
  const [picked, setPicked] = useState<PortalRole | null>(null)
  const role = picked ?? stored
  const [mode, setMode] = useState<'code' | 'password'>('code')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const soon = () => toast.show({ message: tPortal('soon'), tone: 'neutral' })
  const blocked = !online
  const pickRole = (value: string) => {
    if (!isRole(value)) return
    setPicked(value)
    try {
      localStorage.setItem(PORTAL_ROLE_KEY, value)
    } catch {
      /* private mode: the choice lasts for this page only */
    }
  }
  const submitEmail = async (e: FormEvent) => {
    e.preventDefault()
    if (blocked) return
    if (mode === 'code') return onEmailCode ? onEmailCode(email, role) : soon()
    return onPassword ? onPassword(email, password) : soon()
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend>
          <VisuallyHidden>{tPortal('roleLegend')}</VisuallyHidden>
        </legend>
        <SegmentedControl
          semantics="radio"
          name="portal-role"
          value={role}
          onChange={pickRole}
          options={ROLES.map((r) => ({ value: r, label: tRole(r), testId: `portal-role-${r}` }))}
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

      <GoogleButton
        label={t('google')}
        data-testid="portal-google"
        aria-disabled={blocked || undefined}
        onClick={() => {
          if (blocked) return
          return onGoogle ? void onGoogle(role) : soon()
        }}
      />

      <div className="flex items-center gap-3 text-small text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        {t('orEmail')}
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submitEmail} className="flex flex-col gap-4" noValidate>
        <TextField
          label={t('email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          enterKeyHint="go"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          data-testid="portal-email"
        />
        {mode === 'password' && (
          <TextField
            label={t('password')}
            type="password"
            name="password"
            autoComplete="current-password"
            enterKeyHint="go"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            data-testid="portal-password"
          />
        )}
        {mode === 'code' ? (
          <Button type="submit" variant="soft" block aria-disabled={blocked || undefined} data-testid="portal-get-code">
            {t('getCode')}
          </Button>
        ) : (
          <Button type="submit" variant="soft" block aria-disabled={blocked || undefined} data-testid="portal-sign-in">
            {t('signIn')}
          </Button>
        )}
        {mode === 'code' ? (
          <Button
            variant="ghost"
            onClick={() => setMode('password')}
            data-testid="portal-password-toggle"
            className="self-center"
          >
            {t('withPassword')}
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => setMode('code')} data-testid="portal-forgot" className="self-center">
            {t('forgot')}
          </Button>
        )}
      </form>

      <div className="flex flex-col gap-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-body">{t('noAccount')}</span>
          <Button href={`/signup?role=${role}`} variant="soft" size="md" data-testid="portal-signup">
            {t('signUp')}
          </Button>
        </div>
        <TextLink href="/explore" data-testid="portal-guest" className="self-center">
          {t('guest')}
        </TextLink>
      </div>
    </div>
  )
}
