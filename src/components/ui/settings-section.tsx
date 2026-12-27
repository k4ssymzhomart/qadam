import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { SectionHeader, type SectionHeaderProps } from './section-header'

type Own = {
  title: ReactNode
  /** On the right of the title, «Все ›» by default */
  action?: SectionHeaderProps['action']
  /** Fammy's honest footnote under the group: what happens to the data */
  footnote?: ReactNode
  /** The group of `ListRow`s */
  children: ReactNode
  /** A white card from 1200 px, for pages that turn mist there (§6.6, §7.31); the page's grid sets the gaps */
  card?: boolean
  className?: string
}
type SettingsSectionProps = Own & Omit<ComponentPropsWithoutRef<'section'>, keyof Own>

/** A `text-heading` h2 (32 above, 12 below) over a group of rows, with an optional footnote (docs/02 §5.6.8). */
export function SettingsSection({
  title,
  action,
  footnote,
  children,
  card = false,
  className,
  ...rest
}: SettingsSectionProps) {
  return (
    <section className={cn('mt-8', card && 'lg:mt-0 lg:rounded-card lg:bg-white lg:p-6', className)} {...rest}>
      <SectionHeader title={title} action={action} className="mt-0" />
      <div>{children}</div>
      {footnote != null && <p className="mt-3 text-small text-muted">{footnote}</p>}
    </section>
  )
}
