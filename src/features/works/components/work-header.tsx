'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { IconButton } from '@/components/ui/icon-button'

type WithNavigation = Window & { navigation?: { canGoBack: boolean } }

/** Back to the list as it was; whoever came by a link gets the works of the school (as `useBackToFeed` of the actions). */
function useBack() {
  const router = useRouter()
  return () => ((window as WithNavigation).navigation?.canGoBack ? router.back() : router.push('/projects'))
}

/** The bar on the violet picture, below 1200 px. */
export function WorkHeader({ actions }: { actions?: ReactNode }) {
  const t = useTranslations('projects')
  const back = useBack()
  return <AppHeader variant="pushed" tone="violet" title={t('page')} hideTitle back={back} actions={actions} />
}

/** From 1200 px the violet card has no bar. */
export function BackButton() {
  const t = useTranslations('ui')
  const back = useBack()
  return <IconButton glyph="back" label={t('back')} variant="onViolet" onClick={back} />
}
