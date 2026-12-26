import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { assertArtOnViolet, type ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { Button, type ButtonProps } from './button'
import { RepsPattern } from './reps-pattern'

export type EmptyStateProps = Omit<ComponentPropsWithoutRef<'div'>, 'title'> & {
  art: ArtName
  /** A plain fact ending with a period (docs/02 §8.7). */
  title: ReactNode
  /** What makes content appear. */
  body?: ReactNode
  /** `screen`: ink `lg` by default (the screen's only ink) · `section`: soft `md`. Any ButtonProps override. */
  action?: ButtonProps
  size?: 'screen' | 'section'
  headingLevel?: 'h1' | 'h2' | 'h3'
}

const TILE = 'relative isolate flex shrink-0 items-center justify-center overflow-hidden rounded-sheet bg-violet'

/**
 * EmptyState (docs/02 §5.4.12, copy §7.33). `screen`: the violet 148 tile with art 96, a centred title and body,
 * and the action in a bottom block (give the component the remaining height, e.g. `flex-1`, to pin it there).
 * `section`: a violet 96 tile with art 64 on the left. Both check their art on violet.
 */
export function EmptyState({
  art,
  title,
  body,
  action,
  size = 'screen',
  headingLevel = 'h2',
  className,
  ...rest
}: EmptyStateProps) {
  const Heading = headingLevel
  assertArtOnViolet(art, size === 'screen' ? 96 : 64)

  if (size === 'section') {
    return (
      <div data-size="section" className={cn('flex flex-wrap items-start gap-4', className)} {...rest}>
        <div data-surface="violet" className={cn(TILE, 'size-24')}>
          <RepsPattern scale="sm" />
          <Art name={art} size={64} />
        </div>
        {/* under the picture when the longest word does not fit beside it */}
        <div className="flex max-w-full flex-[1_1_8rem] flex-col items-start gap-1 pt-1">
          <Heading className="max-w-full text-heading">{title}</Heading>
          {body && <p className="max-w-full text-body text-muted">{body}</p>}
          {action && <Button variant="soft" size="md" {...action} className={cn('mt-3', action.className)} />}
        </div>
      </div>
    )
  }

  return (
    <div data-size="screen" className={cn('flex flex-col items-center text-center', className)} {...rest}>
      {/* As wide as the page at most: a longer word (Kazakh, 200 % text) breaks instead of widening the column */}
      <div className="@container flex w-full flex-1 flex-col items-center justify-center py-8">
        <div data-surface="violet" className={cn(TILE, 'size-37')}>
          <RepsPattern scale="sm" />
          <Art name={art} size={96} />
        </div>
        <Heading className="mt-6 w-full max-w-81.5 text-title @max-[16rem]:hyphens-auto">{title}</Heading>
        {body && <p className="mt-3 w-full max-w-81.5 text-body text-muted">{body}</p>}
      </div>
      {action && (
        <div className="w-full pb-6 md:flex md:justify-center md:pb-8">
          <Button size="lg" block {...action} className={cn('md:w-auto', action.className)} />
        </div>
      )}
    </div>
  )
}
