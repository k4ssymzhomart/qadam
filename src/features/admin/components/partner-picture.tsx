import { FallbackImage } from '@/components/ui/fallback-image'
import { cn } from '@/lib/cn'

type PartnerPictureProps = {
  src: string | null
  alt: string
  /** What stands there without a picture: «Печати нет» */
  none: string
  size?: 'sm' | 'md'
}

const SIZE = { sm: 'h-16 w-20 p-1.5', md: 'h-24 w-36 p-2' } as const

/** A seal or a logo on white, as a certificate shows it. */
export function PartnerPicture({ src, alt, none, size = 'sm' }: PartnerPictureProps) {
  const nothing = <span className="text-center text-small text-muted">{none}</span>
  return (
    <span
      className={cn(
        'flex max-w-full shrink-0 items-center justify-center overflow-hidden rounded-field border border-line bg-white',
        SIZE[size],
      )}
    >
      {src ? (
        <FallbackImage src={src} alt={alt} className="max-h-full max-w-full object-contain">
          {nothing}
        </FallbackImage>
      ) : (
        nothing
      )}
    </span>
  )
}
