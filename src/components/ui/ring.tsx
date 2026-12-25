import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'

type Own = {
  value: number
  max: number
  size?: 60 | 76
  /** Shown under the ring and read in the accessible name: «Места» → «Места: 28 из 30» */
  label: string
  /** Replaces the default centre (the value, or a check when full) */
  center?: ReactNode
  className?: string
}
type RingProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children' | 'role'>

const GEOMETRY = {
  60: { box: 'size-15', stroke: 5, check: 20 },
  76: { box: 'size-19', stroke: 6, check: 24 },
} as const

/** Fammy ring (docs/02 §5.6.4): violet arc from 12 o'clock on a `line` track; fills in 400 ms (motion-safe). */
export function Ring({ value, max, size = 60, label, center, className, ...rest }: RingProps) {
  const t = useTranslations('ui')
  const { box, stroke, check } = GEOMETRY[size]
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const fraction = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0
  const full = max > 0 && value >= max
  // The arc's dash offset lives in CSS variables so @starting-style can grow it from empty on first paint.
  const arc = { '--ring-c': circumference, '--ring-offset': circumference * (1 - fraction) } as CSSProperties

  return (
    <div
      role="img"
      aria-label={t('ringValue', { label, value, max })}
      className={cn('inline-flex flex-col items-center gap-1.5', className)}
      {...rest}
    >
      <span className={cn('relative flex shrink-0 items-center justify-center', box)}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          aria-hidden="true"
          focusable="false"
          className="absolute inset-0 size-full -rotate-90" // the box grows with the text size
        >
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-line" />
          {fraction > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              style={arc}
              className="stroke-violet [stroke-dashoffset:var(--ring-offset)] starting:[stroke-dashoffset:var(--ring-c)] motion-safe:transition-[stroke-dashoffset] duration-(--dur-slow) ease-standard"
            />
          )}
        </svg>
        <span aria-hidden="true" className="relative text-heading tabular-nums">
          {center !== undefined ? (
            center
          ) : full ? (
            <Glyph name="check" size={check} className="block text-violet" />
          ) : (
            value
          )}
        </span>
      </span>
      <span aria-hidden="true" className="text-center text-small text-muted">
        {label}
      </span>
    </div>
  )
}
