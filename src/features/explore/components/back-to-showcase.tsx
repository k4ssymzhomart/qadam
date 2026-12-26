'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { IconButton } from '@/components/ui/icon-button'

type WithNavigation = Window & { navigation?: { canGoBack: boolean } }

/** Back to the list as it was, or, for somebody who opened a shared link, to the start of the showcase. */
export function BackToShowcase({ className }: { className?: string }) {
  const t = useTranslations('ui')
  const router = useRouter()
  return (
    <IconButton
      glyph="back"
      label={t('back')}
      variant="onViolet"
      onClick={() => ((window as WithNavigation).navigation?.canGoBack ? router.back() : router.push('/explore'))}
      className={className}
    />
  )
}
