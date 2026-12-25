import { useTranslations } from 'next-intl'
import { PicturePage } from '@/components/shell/picture-page'
import { Skeleton } from '@/components/ui/skeleton'

/** The words, the button, the week and the hours in their places. */
export default function HomeLoading() {
  const t = useTranslations('nav')
  return (
    <PicturePage art="compass" supports={['ball', 'rocket']} title={t('home')} loading>
      <Skeleton count={3} />
      <Skeleton variant="row" count={1} />
      <Skeleton variant="card" count={2} cardHeight={148} />
    </PicturePage>
  )
}
