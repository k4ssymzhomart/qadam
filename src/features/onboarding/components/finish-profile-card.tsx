'use client'
import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'
import { PromoCard } from '@/components/ui/promo-card'
import { hasQuestionsLeft, parseDraft, readDraft } from '../draft'

const noChanges = () => () => {}

/** Shown while this device still holds optional onboarding steps (interests, signature, visibility). */
export function FinishProfileCard() {
  const t = useTranslations('home')
  const draft = parseDraft(useSyncExternalStore(noChanges, readDraft, () => null))
  if (!hasQuestionsLeft(draft)) return null
  return (
    <PromoCard
      art="wand"
      title={t('finishProfile')}
      action={{ label: t('finishAction'), href: '/onboarding', testId: 'finish-profile' }}
      data-testid="finish-profile-card"
    />
  )
}
