import { FallbackImage } from '@/components/ui/fallback-image'
import { cn } from '@/lib/cn'

const BOX = 'block aspect-video w-full rounded-field bg-lilac'

/** The picture of a work. Its signed link lives for an hour: on a page left open the lilac tile stays when it is dead. */
export function WorkCover({ src }: { src: string }) {
  return (
    <FallbackImage src={src} alt="" className={cn(BOX, 'object-cover')}>
      <span className={BOX} />
    </FallbackImage>
  )
}
