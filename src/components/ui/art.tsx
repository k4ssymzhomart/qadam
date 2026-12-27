import Image from 'next/image'
import { artSrc, usesOffFilter, type ArtName, type ArtSize } from '@/config/art'
import { cn } from '@/lib/cn'

type ArtProps = {
  name: ArtName
  size: ArtSize
  /** Inactive state: the `-off` file where it exists, otherwise the `art-off` filter (docs/02 §4.5). */
  off?: boolean
  /** Hero art: eager and high fetch priority (Next 16 deprecates `priority` on Image). */
  priority?: boolean
  /** Idle float, moment screens only. */
  float?: boolean
  className?: string
  'data-testid'?: string
}

/** One 3D WebP from public/art (docs/02 §5.1.2). Always decorative: alt is empty and cannot be set. */
export function Art({ name, size, off = false, priority = false, float = false, className, ...rest }: ArtProps) {
  return (
    <Image
      src={artSrc(name, off, size)}
      width={size}
      height={size}
      alt=""
      unoptimized
      draggable={false}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      className={cn(
        'shrink-0 select-none',
        usesOffFilter(name, off) && 'art-off',
        float && 'motion-safe:animate-float',
        className,
      )}
      {...rest}
    />
  )
}
