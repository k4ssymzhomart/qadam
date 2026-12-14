import { useTranslations } from 'next-intl'
import { cn } from '@/lib/cn'
import { VisuallyHidden } from './visually-hidden'

type SpinnerProps = {
  size?: 20 | 56
  /** `default` violet arc on a line track · `onColor` white on violet and semantic fills · `ink` ink on white buttons */
  tone?: 'default' | 'onColor' | 'ink'
  /** Inside a button that already says «Загрузка…» and sets aria-busy */
  decorative?: boolean
  className?: string
}

const TRACK = { default: 'stroke-line', onColor: 'stroke-white/30', ink: 'stroke-ink/20' } as const
const ARC = { default: 'stroke-violet', onColor: 'stroke-white', ink: 'stroke-ink' } as const

/** Fammy spinner (docs/02 §5.4.11): a ring with a 25 % arc; keeps turning under reduced motion (motion-keep). */
export function Spinner({ size = 56, tone = 'default', decorative = false, className }: SpinnerProps) {
  const t = useTranslations('ui')
  const stroke = size === 56 ? 4 : 2.5
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const ring = (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="animate-spin motion-keep"
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={TRACK[tone]} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${c / 4} ${c}`}
        className={ARC[tone]}
      />
    </svg>
  )
  if (decorative) return <span className={cn('inline-flex', className)}>{ring}</span>
  return (
    <span role="status" className={cn('inline-flex', className)}>
      {ring}
      <VisuallyHidden>{t('loading')}</VisuallyHidden>
    </span>
  )
}
