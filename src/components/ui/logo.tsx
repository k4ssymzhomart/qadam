import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { brand } from '@/config/brand'
import { cn } from '@/lib/cn'

// Geometry from brand/logo/qadam-mark.svg (docs/02 §3.3): viewBox 22 × 17.2, bars 4.6 tall, radius 2.3.
const STEPS = [
  { x: 0, y: 12.6, w: 13 }, // bottom step
  { x: 6.5, y: 6.3, w: 10.5 }, // middle step
  { x: 13, y: 0, w: 9 }, // top step: the only violet bar
] as const

type Tone = 'dark' | 'light' | 'ink'

export function Mark({ tone = 'dark', height = 18, className }: { tone?: Tone; height?: number; className?: string }) {
  const lower = tone === 'light' ? '#FFFFFF' : '#0B0B0F'
  const top = tone === 'dark' ? '#5B52FF' : lower
  return (
    <svg
      viewBox="0 0 22 17.2"
      height={height}
      width={(height * 22) / 17.2}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {STEPS.map((s, i) => (
        <rect key={i} x={s.x} y={s.y} width={s.w} height={4.6} rx={2.3} fill={i === 2 ? top : lower} />
      ))}
    </svg>
  )
}

// The only type sizes outside docs/02 §2.5: the logo is a graphic.
const SIZES = {
  sm: { box: 20, mark: 13, word: 14, gap: 6 },
  md: { box: 28, mark: 18, word: 20, gap: 8 },
  lg: { box: 40, mark: 26, word: 28, gap: 12 },
} as const

type LogoProps = {
  variant?: 'lockup' | 'mark'
  tone?: Tone
  size?: keyof typeof SIZES
  href?: string
  className?: string
  'data-testid'?: string
}

/** Mark + live wordmark in Inter 600 from brand.name (docs/02 §3.3). As a link it is named «Qadam — на главную». */
export function Logo({ variant = 'lockup', tone = 'dark', size = 'md', href, className, ...rest }: LogoProps) {
  const t = useTranslations('ui')
  const s = SIZES[size]
  const content = (
    <span aria-hidden="true" className="inline-flex items-center" style={{ height: s.box, gap: s.gap }}>
      <Mark tone={tone} height={s.mark} />
      {variant === 'lockup' && (
        <span
          className={cn('font-semibold leading-none tracking-[-0.02em]', tone === 'light' ? 'text-white' : 'text-ink')}
          style={{ fontSize: s.word }}
        >
          {brand.name}
        </span>
      )}
    </span>
  )
  if (href) {
    return (
      <Link
        href={href}
        aria-label={t('logoHome', { brand: brand.name })}
        className={cn('inline-flex min-h-11 min-w-11 items-center rounded-full', className)}
        {...rest}
      >
        {content}
      </Link>
    )
  }
  return (
    <span role="img" aria-label={brand.name} className={cn('inline-flex items-center', className)} {...rest}>
      {content}
    </span>
  )
}
