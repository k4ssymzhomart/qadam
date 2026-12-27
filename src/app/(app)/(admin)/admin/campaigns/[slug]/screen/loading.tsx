import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { useTranslations } from 'next-intl'

/** The two halves of the screen, still empty: a skeleton would flash on a projector. */
export default function PresenterLoading() {
  const t = useTranslations('ui')
  return (
    <div aria-busy="true" className="fixed inset-0 z-(--z-fullscreen) grid grid-cols-2 bg-white">
      <div className="bg-violet" />
      <VisuallyHidden>{t('loading')}</VisuallyHidden>
    </div>
  )
}
