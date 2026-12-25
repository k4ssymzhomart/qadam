'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { IconButton } from '@/components/ui/icon-button'

type WithNavigation = Window & { navigation?: { canGoBack: boolean } }

/**
 * Back to the list as it was, with its filters and its place. Somebody who came by a shared link or from Telegram has
 * no such list behind them (or a browser that cannot say so): they get the whole feed.
 */
function useBackToFeed() {
  const router = useRouter()
  return () => ((window as WithNavigation).navigation?.canGoBack ? router.back() : router.push('/volunteer'))
}

/** The bar on the violet picture, below 1200 px. */
export function DetailHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  const back = useBackToFeed()
  return <AppHeader variant="pushed" tone="violet" title={title} hideTitle back={back} actions={actions} />
}

/** From 1200 px the violet card has no bar. */
export function BackButton({ className }: { className?: string }) {
  const t = useTranslations('ui')
  const back = useBackToFeed()
  return <IconButton glyph="back" label={t('back')} variant="onViolet" onClick={back} className={className} />
}
