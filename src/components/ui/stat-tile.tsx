import type { ComponentPropsWithoutRef } from 'react'
import type { ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'

type Own = {
  /** Formatted on the server («1 240») */
  value: string | number
  label: string
  /** «+12 за неделю» */
  delta?: string
  art?: ArtName
  /** White text on a violet card */
  onViolet?: boolean
  className?: string
}
type StatTileProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children'>

/** One number with its label (docs/02 §5.6.3) [F5.3]. The label comes first in the DOM, so it reads as a pair. */
export function StatTile({ value, label, delta, art, onViolet = false, className, ...rest }: StatTileProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3.5', className)} {...rest}>
      {art && <Art name={art} size={40} />}
      <dl className="flex min-w-0 flex-col-reverse">
        <dt className={cn('text-label', onViolet ? 'text-white' : 'text-muted')}>{label}</dt>
        <dd className={cn('text-title tabular-nums lg:text-title-xl', onViolet ? 'text-white' : 'text-ink')}>
          {value}
          {delta && (
            <span className={cn('ml-2 text-small-strong', onViolet ? 'text-white' : 'text-violet')}>{delta}</span>
          )}
        </dd>
      </dl>
    </div>
  )
}
