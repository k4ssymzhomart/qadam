import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef, MouseEvent, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph, type GlyphName } from './glyph'
import { HIT_AREA } from './hit-area'
import { Spinner } from './spinner'
import { VisuallyHidden } from './visually-hidden'

export type ButtonVariant = 'ink' | 'white' | 'soft' | 'ghost'
export type ButtonSize = 'lg' | 'md' | 'sm'

type Own = {
  variant?: ButtonVariant
  size?: ButtonSize
  block?: boolean
  loading?: boolean
  icon?: GlyphName
  iconRight?: GlyphName
  /** `onViolet`, ghost only: white text · `onLilac`, white only: its usual hover is the colour of such a card */
  tone?: 'onViolet' | 'onLilac'
  children: ReactNode
  className?: string
}
type AsButton = Own & Omit<ComponentPropsWithoutRef<'button'>, keyof Own> & { href?: undefined }
type AsLink = Own & Omit<ComponentPropsWithoutRef<typeof Link>, keyof Own> & { href: string }
export type ButtonProps = AsButton | AsLink

// `py`: a label of several lines (very large text) keeps clear of the round edge; one line stands in the minimum height
const SIZE: Record<ButtonSize, string> = {
  lg: 'min-h-14 px-6 py-2 rounded-pill text-body-strong',
  md: 'min-h-12 px-5 py-2 rounded-full text-label font-semibold',
  sm: cn('min-h-9 px-4 py-1.5 rounded-full text-small-strong', HIT_AREA),
}
const VARIANT: Record<ButtonVariant, string> = {
  ink: 'bg-ink text-white hover:bg-ink-hover active:bg-ink-hover',
  white: 'bg-white text-ink hover:bg-lilac active:bg-lilac',
  soft: 'bg-mist text-ink hover:bg-line active:bg-line',
  ghost: 'min-h-11 px-4 text-label text-muted hover:text-ink active:text-ink',
}
const SPINNER_TONE = { ink: 'onColor', white: 'ink', soft: 'ink', ghost: 'ink' } as const

/** Fammy pill button (docs/02 §5.2.1). One ink button per screen (§1.2); labels wrap, never truncate. */
export function Button(props: ButtonProps) {
  const t = useTranslations('ui')
  const { variant = 'ink', size = 'lg', block, loading, icon, iconRight, tone, children, className, ...rest } = props
  const classes = cn(
    'relative inline-flex max-w-full items-center justify-center gap-2 text-center whitespace-normal select-none',
    'transition-[background-color,color,transform] duration-(--dur-fast) ease-standard motion-safe:active:scale-[.98]',
    'disabled:pointer-events-none disabled:opacity-40 aria-disabled:opacity-40',
    SIZE[size],
    VARIANT[variant],
    variant === 'ghost' && tone === 'onViolet' && 'text-white hover:text-white hover:underline active:text-white',
    variant === 'white' && tone === 'onLilac' && 'hover:bg-lilac-2 active:bg-lilac-2',
    block && 'w-full',
    loading && 'pointer-events-none',
    className,
  )
  const body = (
    <>
      <span className={cn('inline-flex min-w-0 items-center justify-center gap-2', loading && 'opacity-0')}>
        {icon && <Glyph name={icon} size={20} className="shrink-0" />}
        <span className="min-w-0">{children}</span>
        {iconRight && <Glyph name={iconRight} size={20} className="shrink-0" />}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner
            size={20}
            decorative
            tone={variant === 'ghost' && tone === 'onViolet' ? 'onColor' : SPINNER_TONE[variant]}
          />
          <VisuallyHidden>{t('loading')}</VisuallyHidden>
        </span>
      )}
    </>
  )

  if (rest.href !== undefined) {
    const { href, ...linkRest } = rest as AsLink
    return (
      <Link href={href} data-variant={variant} aria-busy={loading || undefined} className={classes} {...linkRest}>
        {body}
      </Link>
    )
  }
  const { onClick, type = 'button', ...buttonRest } = rest as AsButton
  return (
    <button
      type={type}
      data-variant={variant}
      aria-busy={loading || undefined}
      className={classes}
      onClick={
        onClick &&
        ((e: MouseEvent<HTMLButtonElement>) => {
          if (loading) return e.preventDefault() // repeat taps are ignored while loading
          onClick(e)
        })
      }
      {...buttonRest}
    >
      {body}
    </button>
  )
}
