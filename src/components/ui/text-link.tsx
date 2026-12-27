import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { VisuallyHidden } from './visually-hidden'

type TextLinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'href'> & {
  href: string
  /** violet on white and mist · violet-press on lilac · white on violet */
  tone?: 'violet' | 'violet-press' | 'white'
  external?: boolean
  children: ReactNode
}

const TONE = { violet: 'text-violet', 'violet-press': 'text-violet-press', white: 'text-white' } as const

/** For a button that has to look like the links beside it */
export const TEXT_LINK =
  'inline-flex min-h-11 items-center gap-1 text-label font-semibold underline-offset-4 hover:underline focus-visible:underline'

/** Fammy text link (docs/02 §5.2.3): text-label 600, underline on hover and focus, 44 px tall target. */
export function TextLink({ href, tone = 'violet', external, children, className, ...rest }: TextLinkProps) {
  const t = useTranslations('ui')
  const classes = cn(TEXT_LINK, TONE[tone], className)
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes} {...rest}>
        {children}
        <Glyph name="external" size={16} />
        <VisuallyHidden>{t('newTab')}</VisuallyHidden>
      </a>
    )
  }
  return (
    <Link href={href} className={classes} {...rest}>
      {children}
    </Link>
  )
}
