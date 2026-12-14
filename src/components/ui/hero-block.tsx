import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { assertArtOnViolet, type ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { RepsPattern } from './reps-pattern'

type HeroBlockProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  art: ArtName
  /** `hero` 264 + safe area with art 212 · `compact` 208 + safe area with art 124 (onboarding, builders) */
  size: 'hero' | 'compact'
  /** An `AppHeader tone="violet"`, which brings its own `--safe-top`; without it the header space stays empty. */
  header?: ReactNode
  /** `bottom` for characters standing on the edge */
  anchor?: 'center' | 'bottom'
  loading?: boolean
}

const MIN_H = {
  hero: 'min-h-[calc(var(--spacing-hero)+var(--safe-top))]',
  compact: 'min-h-[calc(var(--spacing-hero-compact)+var(--safe-top))]',
} as const
const ART_SIZE = { hero: 212, compact: 124 } as const
// the art box (and the loading circle at 60 % of it); compact art grows to 212 on the tablet card
const ART_BOX = { hero: 'size-53', compact: 'size-31 md:size-53' } as const
const ANCHOR = { center: 'items-center', bottom: 'items-end' } as const

/**
 * Fammy's "Picture" block, the violet top of archetype A (docs/02 §5.1.5). Full-bleed below 768 px, a 280-tall
 * `rounded-sheet` card from 768 px, not rendered from 1200 px (SplitLayout and DetailLayout take over).
 * Decorative: the screen's h1 sits in the white words block below.
 */
export function HeroBlock({
  art,
  size,
  header,
  anchor = 'center',
  loading = false,
  className,
  ...rest
}: HeroBlockProps) {
  assertArtOnViolet(art, ART_SIZE[size])
  return (
    <div
      data-surface="violet"
      data-size={size}
      className={cn(
        // overflow-clip, not hidden: a sticky header inside keeps sticking to the viewport
        'relative isolate flex flex-col overflow-clip bg-violet lg:hidden',
        MIN_H[size],
        'md:min-h-70 md:rounded-sheet',
        className,
      )}
      {...rest}
    >
      <RepsPattern scale="md" />
      {header ?? <div aria-hidden="true" className="h-(--header-h) shrink-0" />}
      <div className={cn('flex flex-1 justify-center pt-2', ANCHOR[anchor])}>
        {loading ? (
          <div
            aria-hidden="true"
            data-testid="hero-loading"
            className={cn('flex items-center justify-center', ART_BOX[size])}
          >
            <div className="size-3/5 rounded-full bg-violet-tint motion-safe:animate-pulse-soft" />
          </div>
        ) : (
          <Art name={art} size={ART_SIZE[size]} priority className={ART_BOX[size]} />
        )}
      </div>
    </div>
  )
}
