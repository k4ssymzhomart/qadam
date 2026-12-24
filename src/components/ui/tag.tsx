import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { Glyph, type GlyphName } from './glyph'

export type TagTone = 'skill' | 'quiet' | 'swap' | 'onViolet'

type Own = {
  /** skill: lilac, on white · quiet: mist, on white · swap: white, on mist or lilac · onViolet: white, on violet */
  tone?: TagTone
  label: string
  glyph?: GlyphName
  className?: string
}
type TagProps = Own & Omit<ComponentPropsWithoutRef<'span'>, keyof Own | 'children'>

// docs/02 §5.6.10 with the §2.4 pairs: violet-press on lilac 5.65, muted on mist 5.23, ink and violet-press on white.
const TONE: Record<TagTone, string> = {
  skill: 'bg-lilac text-violet-press',
  quiet: 'bg-mist text-muted',
  swap: 'bg-white text-ink',
  onViolet: 'bg-white text-violet-press',
}

/** Fammy Tag (docs/02 §5.6.10): static, never interactive (use `Chip` for that); long labels wrap. */
export function Tag({ tone = 'skill', label, glyph, className, ...rest }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6.5 max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-small-strong',
        TONE[tone],
        className,
      )}
      {...rest}
    >
      {glyph && <Glyph name={glyph} width={14} height={14} className="shrink-0" />}
      {/* not `wrap-anywhere`: a table would then squeeze the column down to one letter */}
      <span className="min-w-0 wrap-break-word">{label}</span>
    </span>
  )
}
