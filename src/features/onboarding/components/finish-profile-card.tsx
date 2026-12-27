'use client'
import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'
import { PromoCard } from '@/components/ui/promo-card'
import { hasQuestionsLeft, isUnasked, parseDraft, readDraft } from '../draft'

const noChanges = () => () => {}

type FinishProfileCardProps = {
  /** The account was made on /go, which asks none of these questions, and still has no interests (P6-S21) */
  fromLaunch: boolean
}

/** Shown while this device still holds optional onboarding steps (interests, signature, visibility). */
export function FinishProfileCard({ fromLaunch }: FinishProfileCardProps) {
  const t = useTranslations('home')
  const raw = useSyncExternalStore<string | null | undefined>(noChanges, readDraft, () => undefined)
  if (raw === undefined || !(hasQuestionsLeft(parseDraft(raw)) || isUnasked(raw, fromLaunch))) return null
  return (
    <PromoCard
      art="wand"
      title={t('finishProfile')}
      action={{ label: t('finishAction'), href: '/onboarding', testId: 'finish-profile' }}
      data-testid="finish-profile-card"
    />
  )
}
