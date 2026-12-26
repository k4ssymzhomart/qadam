'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { IconButton } from '@/components/ui/icon-button'

type WithNavigation = Window & { navigation?: { canGoBack: boolean } }

/** Back to the search as it was; whoever came by a link gets an empty one (as `WorkHeader`). */
function useBack() {
  const router = useRouter()
  return () => ((window as WithNavigation).navigation?.canGoBack ? router.back() : router.push('/committee'))
}

/** The bar on the violet picture, below 1200 px. The name stands once, in the words. */
export function PortfolioHeader() {
  const t = useTranslations('export')
  const back = useBack()
  return <AppHeader variant="pushed" tone="violet" title={t('pdf.title')} hideTitle back={back} />
}

/** From 1200 px the violet card has no bar. */
export function PortfolioBack({ className }: { className?: string }) {
  const t = useTranslations('ui')
  const back = useBack()
  return <IconButton glyph="back" label={t('back')} variant="onViolet" onClick={back} className={className} />
}
