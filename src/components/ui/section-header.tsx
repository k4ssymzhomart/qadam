import { useTranslations } from 'next-intl'
import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Glyph } from './glyph'
import { TEXT_LINK, TextLink } from './text-link'

type Own = {
  title: ReactNode
  /** `text-small-strong text-muted`, sentence case, above the title */
  overline?: ReactNode
  /** A link on the right, or a button that opens a sheet; its text defaults to ui.all («Все») */
  action?: { href: string; label?: string } | { onClick: () => void; label?: string }
  className?: string
}
export type SectionHeaderProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children'>

/** «All» in English is narrower than a finger */
const ALL = 'min-w-11 shrink-0 justify-end'

/** A `text-heading` h2 with an optional overline and «Все ›» link; 32 above, 12 below (docs/02 §5.6.9). */
export function SectionHeader({ title, overline, action, className, ...rest }: SectionHeaderProps) {
  const t = useTranslations('ui')
  const titleId = useId()
  const all = action && (
    <>
      {action.label ?? t('all')}
      <Glyph name="chevron-right" size={16} />
    </>
  )
  return (
    <div className={cn('mt-8 mb-3 flex flex-col gap-1', className)} {...rest}>
      {overline != null && <p className="text-small-strong text-muted">{overline}</p>}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        {/* A long title takes two lines; the link goes under it only when the text is very large */}
        <h2 id={titleId} className="min-w-0 flex-[1_1_10rem] text-heading">
          {title}
        </h2>
        {/* The heading gives «Все» its context for screen readers (WCAG 2.4.4). */}
        {action &&
          ('href' in action ? (
            <TextLink href={action.href} aria-describedby={titleId} className={ALL}>
              {all}
            </TextLink>
          ) : (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-describedby={titleId}
              onClick={action.onClick}
              className={cn(TEXT_LINK, ALL, 'text-violet')}
            >
              {all}
            </button>
          ))}
      </div>
    </div>
  )
}
