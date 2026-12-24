import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { cn } from '@/lib/cn'

/** Dashboards (docs/02 §6.6): 12 columns, gap 24, padding 48, max 1256 on mist; 2 columns on tablets; stacked on phones. */
export function BentoGrid({ className, ...rest }: ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cn('bg-mist md:px-page lg:px-page-lg lg:py-12', className)}>
      <div
        className="mx-auto grid max-w-app grid-cols-1 gap-6 px-page py-8 md:grid-cols-2 md:px-0 lg:grid-cols-12 lg:py-0"
        {...rest}
      />
    </div>
  )
}

const SPAN = { 4: 'lg:col-span-4', 6: 'lg:col-span-6', 8: 'lg:col-span-8', 12: 'lg:col-span-12' } as const

type BentoCardProps = Omit<ComponentPropsWithoutRef<'section'>, 'title'> & {
  span: keyof typeof SPAN
  /** violet hero card: padding 32, Reps lg with a quiet start, white text, spans both tablet columns */
  hero?: boolean
  title?: ReactNode
  action?: ReactNode
}

export function BentoCard({ span, hero, title, action, className, children, ...rest }: BentoCardProps) {
  return (
    <section
      data-surface={hero ? 'violet' : undefined}
      className={cn(
        'relative flex flex-col gap-4 rounded-card',
        SPAN[span],
        hero ? 'isolate overflow-hidden bg-violet p-8 text-white md:col-span-2' : 'bg-white p-6',
        className,
      )}
      {...rest}
    >
      {hero && <RepsPattern scale="lg" quiet="start" />}
      {(title || action) && (
        <header className="flex items-center justify-between gap-4">
          {title && <h2 className="min-w-0 text-heading">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  )
}
