import Link from 'next/link'
import type { ComponentPropsWithoutRef } from 'react'
import { assertArtOnViolet, type ArtName } from '@/config/art'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { Glyph } from './glyph'

type Own = {
  /** Formatted on the server («1 240») */
  value: string | number
  label: string
  /** «+12 за неделю» */
  delta?: string
  /** On violet only art that is safe there at 40 px */
  art?: ArtName
  /** White text on a violet card */
  onViolet?: boolean
  className?: string
}
type AsBlock = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children'> & { href?: undefined }
/** The whole tile leads to the screen behind the number */
type AsLink = Own & Omit<ComponentPropsWithoutRef<typeof Link>, keyof Own | 'children' | 'href'> & { href: string }
export type StatTileProps = AsBlock | AsLink

const TILE = 'flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1'

/**
 * One number with its label (docs/02 §5.6.3) [F5.3]. The label comes first in the DOM, so it reads as a pair. Several of
 * them stand in `grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))]`: one column when the text is very large.
 */
export function StatTile({ value, label, delta, art, onViolet = false, className, ...rest }: StatTileProps) {
  if (art && onViolet) assertArtOnViolet(art, 40)
  const leads = rest.href !== undefined
  const body = (
    <>
      {art && <Art name={art} size={40} />}
      {/* basis: with no room for a word beside the picture they go under it */}
      <dl className={cn('flex min-w-0 flex-col-reverse', art && 'grow basis-22')}>
        <dt
          className={cn(
            'text-label wrap-break-word',
            onViolet ? 'text-white' : 'text-muted',
            leads && 'underline-offset-4 group-hover/stat:underline',
          )}
        >
          {/* the last word brings the room for the arrow along, so the arrow never stands alone on a line */}
          <span className={cn(leads && 'pr-4.5')}>{label}</span>
          {leads && <Glyph name="chevron-right" size={16} className="-ml-4 inline-block align-text-bottom" />}
        </dt>
        <dd
          className={cn(
            'flex flex-wrap items-baseline gap-x-2 text-title tabular-nums lg:text-title-xl',
            onViolet ? 'text-white' : 'text-ink',
          )}
        >
          <span className="min-w-0 wrap-break-word">{value}</span>
          {delta && <span className={cn('text-small-strong', onViolet ? 'text-white' : 'text-violet')}>{delta}</span>}
        </dd>
      </dl>
    </>
  )
  if (rest.href !== undefined) {
    return (
      <Link className={cn('group/stat min-h-11 rounded-tile', TILE, className)} {...rest}>
        {body}
      </Link>
    )
  }
  return (
    <div className={cn(TILE, className)} {...rest}>
      {body}
    </div>
  )
}
