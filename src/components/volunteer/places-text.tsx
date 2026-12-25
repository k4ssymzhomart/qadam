import { useTranslations } from 'next-intl'
import { cn } from '@/lib/cn'

/** From here on the line counts what is left, in the warning ink (docs/02 §5.7.1) */
const FEW = 3

type PlacesTextProps = {
  /** null = no limit */
  capacity: number | null
  taken: number
  /** The action is over or no longer open: free places are no reason to hurry */
  finished?: boolean
  className?: string
}

/** «12 из 30 мест», or «Осталось 3 места» while the last ones go. */
export function PlacesText({ capacity, taken, finished = false, className }: PlacesTextProps) {
  const t = useTranslations('volunteer')
  if (capacity === null) return <span className={cn('text-small text-muted', className)}>{t('noLimit')}</span>
  const left = Math.max(capacity - taken, 0)
  const few = !finished && left <= FEW
  return (
    <span
      data-few={few || undefined}
      className={cn(few ? 'text-small-strong text-warning-ink' : 'text-small text-muted', className)}
    >
      {/* none left: the count says it better than «Осталось 0 мест» */}
      {few && left > 0 ? t('placesLeft', { n: left }) : t('feed.placesTaken', { taken, capacity })}
    </span>
  )
}
