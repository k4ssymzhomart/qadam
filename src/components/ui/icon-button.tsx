import Link from 'next/link'
import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { Glyph, type GlyphName } from './glyph'

type Variant = 'plain' | 'soft' | 'ink' | 'white' | 'lilac' | 'onViolet'
type Own = {
  glyph: GlyphName
  /** Required: becomes aria-label. With a badge, pass the name that says so («Уведомления, есть новые»). */
  label: string
  variant?: Variant
  size?: 'md' | 'sm'
  badge?: boolean
  pressed?: boolean
  className?: string
}
type AsButton = Own & Omit<ComponentPropsWithoutRef<'button'>, keyof Own | 'children'> & { href?: undefined }
type AsLink = Own & Omit<ComponentPropsWithoutRef<typeof Link>, keyof Own | 'children'> & { href: string }

const CIRCLE: Record<Variant, string> = {
  plain: 'text-ink group-hover:bg-mist',
  soft: 'bg-mist text-ink group-hover:bg-line',
  ink: 'bg-ink text-white group-hover:bg-ink-hover',
  white: 'bg-white text-ink group-hover:bg-lilac',
  lilac: 'bg-lilac text-violet-press group-hover:bg-lilac-2',
  onViolet: 'text-white group-hover:bg-violet-press',
}

/** Icon-only action with a 44 × 44 hit area (docs/02 §5.2.2). */
export function IconButton(props: AsButton | AsLink) {
  const { glyph, label, variant = 'plain', size = 'md', badge, pressed, className, ...rest } = props
  const glyphSize = size === 'sm' ? 16 : variant === 'plain' || variant === 'onViolet' ? 24 : 20
  const classes = cn(
    'group relative inline-flex size-11 shrink-0 items-center justify-center rounded-full',
    'disabled:pointer-events-none disabled:opacity-40',
    className,
  )
  const testId = (rest as { 'data-testid'?: string })['data-testid']
  const body = (
    <>
      <span
        className={cn(
          'flex items-center justify-center rounded-full transition-colors duration-(--dur-fast) motion-safe:group-active:scale-[.98]',
          size === 'sm' ? 'size-8' : 'size-10',
          CIRCLE[variant],
        )}
      >
        <Glyph name={glyph} size={glyphSize} />
      </span>
      {badge && (
        <span
          aria-hidden="true"
          data-testid={testId && `${testId}-dot`}
          className={cn(
            'absolute right-2 top-2 size-2 rounded-full ring-2',
            variant === 'onViolet' ? 'bg-white ring-violet' : 'bg-ink ring-white',
          )}
        />
      )}
    </>
  )
  if (rest.href !== undefined) {
    const { href, ...linkRest } = rest as AsLink
    return (
      <Link href={href} aria-label={label} data-variant={variant} className={classes} {...linkRest}>
        {body}
      </Link>
    )
  }
  const { type = 'button', ...buttonRest } = rest as AsButton
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      data-variant={variant}
      className={classes}
      {...buttonRest}
    >
      {body}
    </button>
  )
}
