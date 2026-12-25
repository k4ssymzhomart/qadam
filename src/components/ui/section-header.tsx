import { useTranslations } from 'next-intl'
import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { TextLink } from './text-link'

type Own = {
  title: ReactNode
  /** `text-small-strong text-muted`, sentence case, above the title */
  overline?: ReactNode
  /** A link on the right; its text defaults to ui.all («Все») */
  action?: { href: string; label?: string }
  className?: string
}
type SectionHeaderProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children'>

/** A `text-heading` h2 with an optional overline and «Все ›» link; 32 above, 12 below (docs/02 §5.6.9). */
export function SectionHeader({ title, overline, action, className, ...rest }: SectionHeaderProps) {
  const t = useTranslations('ui')
  const titleId = useId()
  return (
    <div className={cn('mt-8 mb-3 flex flex-col gap-1', className)} {...rest}>
      {overline != null && <p className="text-small-strong text-muted">{overline}</p>}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={titleId} className="min-w-0 text-heading">
          {title}
        </h2>
        {action && (
          // The heading gives «Все» its context for screen readers (WCAG 2.4.4).
          <TextLink href={action.href} aria-describedby={titleId} className="shrink-0">
            {action.label ?? t('all')}
            <Glyph name="chevron-right" size={16} />
          </TextLink>
        )}
      </div>
    </div>
  )
}
