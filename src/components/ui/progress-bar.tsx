import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef, CSSProperties } from 'react'
import { cn } from '@/lib/cn'

type Own = {
  value?: number
  max?: number
  /** Pending part after `value`, drawn as a lilac-2 segment (e.g. hours awaiting confirmation) */
  pending?: number
  /** Unknown progress: a sliding 30 % segment; a static half bar plus «Загрузка…» under reduced motion */
  indeterminate?: boolean
  /** 6 tall by default, 4 inside rows */
  size?: 6 | 4
  /** aria-label; or pass aria-labelledby */
  label?: string
  className?: string
}
type ProgressBarProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children' | 'role'>

const HEIGHT = { 6: 'h-1.5', 4: 'h-1' } as const
// Each segment reads its width from --fill; it grows from 0 on first paint and on every change (400 ms, motion-safe).
const SEGMENT =
  'absolute inset-y-0 left-0 w-(--fill) rounded-full starting:w-0 motion-safe:transition-[width] duration-(--dur-slow) ease-standard'

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(Math.max(n, 0), 1) : 0)
const fill = (fraction: number) => ({ '--fill': `${fraction * 100}%` }) as CSSProperties

/** Fammy progress bar (docs/02 §5.6.5): violet on a `line` track (4.20:1), optional pending segment. */
export function ProgressBar({
  value = 0,
  max = 100,
  pending = 0,
  indeterminate = false,
  size = 6,
  label,
  className,
  ...rest
}: ProgressBarProps) {
  const t = useTranslations('ui')
  const total = max > 0 ? max : 1
  const done = clamp01(value / total)
  const withPending = clamp01((value + Math.max(pending, 0)) / total)
  // No values at all while indeterminate (WAI-ARIA progressbar: aria-valuenow stays unset).
  const values = indeterminate
    ? {}
    : { 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': Math.min(Math.max(value, 0), max) }

  return (
    <div role="progressbar" aria-label={label} {...values} className={cn('flex flex-col gap-1.5', className)} {...rest}>
      <div className={cn('relative w-full overflow-hidden rounded-full bg-line', HEIGHT[size])}>
        {indeterminate ? (
          <div className="absolute inset-y-0 left-0 w-3/10 rounded-full bg-violet motion-safe:animate-indeterminate motion-reduce:w-1/2" />
        ) : (
          <>
            {withPending > done && <div className={cn(SEGMENT, 'bg-lilac-2')} style={fill(withPending)} />}
            {done > 0 && <div className={cn(SEGMENT, 'bg-violet')} style={fill(done)} />}
          </>
        )}
      </div>
      {indeterminate && <span className="hidden text-small text-muted motion-reduce:block">{t('loading')}</span>}
    </div>
  )
}
