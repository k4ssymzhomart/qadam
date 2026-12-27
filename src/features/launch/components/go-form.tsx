'use client'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { preconnect } from 'react-dom'
import { Button } from '@/components/ui/button'
import { GoogleButton } from '@/components/ui/google-button'
import { Notice } from '@/components/ui/notice'
import { rememberTrip } from '../google-trip'
import type { InAppStatus } from '../inapp'
import type { LaunchFormValues } from '../types'
import { AuthNotice, type AuthError } from './auth-notice'
import { useInAppGate } from './in-app-gate'
import { LaunchFields } from './launch-fields'
import { useLaunchForm, type LaunchFormAction } from './use-launch-form'
import { useSlow } from './use-post-form'

type GoFormProps = {
  /** `startLaunchGoogle` for this campaign */
  action: LaunchFormAction
  slug: string
  /** ISO, the server's time when the page was made */
  made: string
  /** The school of the campaign, '' when it has no name to show */
  school: string
  /** What the server makes of the user agent */
  agent: InAppStatus
  error: AuthError | null
  /** The words above the form */
  children: ReactNode
}

const EMPTY: LaunchFormValues = { first_name: '', last_name: '', grade: '', accept_terms: false }

/** The way to a coupon for somebody who is signed out (docs/04 §4.2, §4.4): the form first, then Google and nothing else. */
export function GoForm({ action, slug, made, school, agent, error, children }: GoFormProps) {
  const t = useTranslations('launch.go')
  const profile = useTranslations('launch.profile')
  const inapp = useTranslations('launch.inapp')
  const gate = useInAppGate(slug, agent)
  const { form, fields, sending, answer } = useLaunchForm(action, {
    made,
    prefill: EMPTY,
    onSend: rememberTrip,
  })
  const slow = useSlow(sending)

  if (gate.blocked)
    return (
      <>
        {children}
        <Button variant="soft" block onClick={gate.open} data-testid="go-inapp-reopen">
          {inapp('reopen')}
        </Button>
        {gate.sheet}
      </>
    )

  // The next page after this form is Google, on the way there the address of our project
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) preconnect(process.env.NEXT_PUBLIC_SUPABASE_URL)
  return (
    <>
      <AuthNotice
        slug={slug}
        error={error}
        onRestart={() => form.ref.current?.querySelector<HTMLElement>('[name="first_name"]')?.focus()}
        onOpenInBrowser={gate.open}
      />
      {children}
      <form {...form} data-testid="go-form" className="flex flex-col gap-6">
        <p className="text-body text-muted">{profile('body')}</p>
        <LaunchFields school={school} {...fields} />
        {(answer?.retry || answer?.refusal) && (
          <Notice tone="danger" live="alert">
            {t('failed')}
          </Notice>
        )}
        <div className="flex flex-col gap-2">
          <GoogleButton type="submit" label={sending ? t('redirecting') : t('google')} data-testid="go-google-submit" />
          <div aria-live="polite" className="flex flex-col gap-2 text-small text-muted">
            {slow && <p>{t('slow')}</p>}
            <p>{t('googleDomain')}</p>
          </div>
        </div>
      </form>
      {gate.sheet}
    </>
  )
}
