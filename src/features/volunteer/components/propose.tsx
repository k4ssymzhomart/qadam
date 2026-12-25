'use client'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ConfirmSchoolSheet } from '@/features/onboarding'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'

/** To the form, or for a student the school has not confirmed yet to «Подтверди школу» (docs/02 §7.6). */
function usePropose(limited: boolean): [Pick<ButtonProps, 'onClick' | 'href'>, ReactNode] {
  const { value, show, sheet } = useSheet<true>()
  const [pending, run] = useRun()
  return [
    limited ? { onClick: () => show(true) } : { href: '/volunteer/new' },
    value && <ConfirmSchoolSheet {...sheet} pending={pending} run={run} />,
  ]
}

/** «Предложить акцию» beside the title: a round «+» on phones, with its words from 768 px. */
export function ProposeButton({ limited }: { limited: boolean }) {
  const t = useTranslations('volunteer')
  const [target, sheet] = usePropose(limited)
  return (
    <>
      <Button
        {...(target as ButtonProps)}
        variant="soft"
        size="md"
        icon="plus"
        className="shrink-0 max-md:size-11 max-md:min-h-11 max-md:px-0 max-md:[&>span]:gap-0 lg:bg-white lg:hover:bg-lilac lg:active:bg-lilac"
        data-testid="volunteer-propose"
      >
        <span className="max-md:sr-only">{t('propose')}</span>
      </Button>
      {sheet}
    </>
  )
}

/** The school has no actions ahead (docs/02 §7.33 row 1). */
export function EmptyFeed({ limited }: { limited: boolean }) {
  const t = useTranslations('volunteer')
  const [target, sheet] = usePropose(limited)
  return (
    <>
      <EmptyState
        art="megaphone"
        title={t('empty')}
        body={t('emptyBody')}
        action={{ ...target, children: t('propose'), 'data-testid': 'volunteer-propose-empty' } as ButtonProps}
        data-testid="volunteer-empty"
      />
      {sheet}
    </>
  )
}
