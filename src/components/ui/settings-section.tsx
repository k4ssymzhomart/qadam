import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Own = {
  title: ReactNode
  /** Fammy's honest footnote under the group: what happens to the data */
  footnote?: ReactNode
  /** The group of `ListRow`s */
  children: ReactNode
  className?: string
}
type SettingsSectionProps = Own & Omit<ComponentPropsWithoutRef<'section'>, keyof Own>

/** A `text-heading` h2 (32 above, 12 below) over a group of rows, with an optional footnote (docs/02 §5.6.8). */
export function SettingsSection({ title, footnote, children, className, ...rest }: SettingsSectionProps) {
  return (
    <section className={cn('mt-8', className)} {...rest}>
      <h2 className="mb-3 text-heading">{title}</h2>
      <div>{children}</div>
      {footnote != null && <p className="mt-3 text-small text-muted">{footnote}</p>}
    </section>
  )
}
