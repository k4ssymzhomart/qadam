'use client'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { LaunchMoment } from '@/components/launch/launch-moment'
import { SignOutButton } from '@/components/launch/sign-out-button'
import { ActionBar } from '@/components/shell/action-bar'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { SplitLayout } from '@/components/shell/split-layout'
import { Button } from '@/components/ui/button'
import { HeroBlock } from '@/components/ui/hero-block'
import { Logo } from '@/components/ui/logo'
import { Notice } from '@/components/ui/notice'
import { GoHeader } from './go-header'
import { LaunchFields } from './launch-fields'
import { RefusalView } from './refusal-view'
import { useLaunchForm, type LaunchFormAction } from './use-launch-form'
import { useSlow } from './use-post-form'

type LastStepProps = {
  /** `completeLaunchProfile` for this campaign */
  action: LaunchFormAction
  slug: string
  /** ISO, the server's time when the page was made */
  made: string
  school: string
  /** Own names, as Google or the person has given them */
  firstName: string
  lastName: string
  /** Whose account this is */
  account: string
  /** Above the words: the campaign is a test */
  ribbon?: ReactNode
}

/**
 * «Последний шаг» (docs/04 §4.4): somebody is signed in and has no account of ours yet, because the form of `/go` was not
 * filled in or has expired on the way. The same fields, and the coupon follows at once.
 */
export function LastStep({ action, slug, made, school, firstName, lastName, account, ribbon }: LastStepProps) {
  const t = useTranslations('launch.go')
  const profile = useTranslations('launch.profile')
  const { form, fields, sending, answer } = useLaunchForm(action, {
    made,
    prefill: { first_name: firstName, last_name: lastName, grade: '', accept_terms: false },
  })
  const slow = useSlow(sending)
  const signedInAs = t('signedInAs', { name: account })

  if (answer?.refusal)
    return (
      <LaunchMoment header={<GoHeader />}>
        <RefusalView {...answer.refusal} account={<SignOutButton slug={slug}>{signedInAs}</SignOutButton>} />
      </LaunchMoment>
    )
  return (
    <SplitLayout
      art="nametag"
      panel="half"
      hero={
        <div className="md:px-page md:pt-6">
          <HeroBlock
            art="nametag"
            size="compact"
            className="md:mx-auto md:max-w-column"
            header={<GoHeader className="md:pt-0" />}
          />
        </div>
      }
    >
      <form
        {...form}
        data-testid="go-last-step"
        className="flex flex-col gap-6 max-md:min-h-[calc(100dvh-var(--spacing-hero-compact)-var(--safe-top)-4rem)]"
      >
        <div className="hidden items-center justify-between gap-2 lg:flex">
          <Logo size="sm" />
          <LanguageSwitcher variant="inline" />
        </div>
        {ribbon}
        <div className="@container flex flex-col items-start gap-3">
          <h1 className="text-title wrap-break-word @max-[16rem]:hyphens-auto">{profile('title')}</h1>
          <p className="text-body text-muted">{profile('body')}</p>
          <div className="-ml-4 *:text-start">
            <SignOutButton slug={slug} onWhite>
              {signedInAs}
            </SignOutButton>
          </div>
        </div>
        <LaunchFields school={school} {...fields} />
        {answer?.retry && (
          <Notice tone="danger" live="alert">
            {t('failed')}
          </Notice>
        )}
        <ActionBar
          primary={
            <Button type="submit" block loading={sending} data-testid="go-last-step-submit">
              {profile('submit')}
            </Button>
          }
          secondary={
            <Button variant="ghost" block href="/onboarding?role=teacher" prefetch={false}>
              {profile('teacher')}
            </Button>
          }
          note={slow && t('slow')}
          className="-mx-page mt-auto -mb-[calc(3.5rem+1px)] md:mx-0 md:mb-0"
        />
      </form>
    </SplitLayout>
  )
}
