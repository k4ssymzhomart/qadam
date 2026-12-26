import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import type { StatusTone } from './status-pill'
import { VisuallyHidden } from './visually-hidden'

export type TimelineItem = {
  key: string
  title: string
  /** Formatted on the server */
  date?: string | null
  /** Colour of the dot (default info, the brand violet); an item that lies ahead has none */
  tone?: StatusTone
  /** done (default) · now: `aria-current="step"` · next: a hollow dot */
  state?: 'done' | 'now' | 'next'
}
type StatusTimelineProps = Omit<ComponentPropsWithoutRef<'ol'>, 'children'> & { items: TimelineItem[] }

// The ink of each tone: solid semantic fills belong to scan results alone (docs/02 §2.3 rule 1)
const DOT: Record<StatusTone, string> = {
  neutral: 'bg-gray',
  info: 'bg-violet',
  success: 'bg-success-ink',
  warning: 'bg-warning-ink',
  danger: 'bg-danger-ink',
}

/** Review rounds of a work, stages of a hackathon (docs/02 §5.6.15), in the order they are given. */
export function StatusTimeline({ items, className, ...rest }: StatusTimelineProps) {
  const t = useTranslations('ui')
  return (
    <ol className={cn('flex flex-col', className)} {...rest}>
      {items.map(({ key, title, date, tone = 'info', state = 'done' }, i) => (
        <li
          key={key}
          data-id={key}
          data-state={state}
          aria-current={state === 'now' ? 'step' : undefined}
          className="relative flex gap-3 pb-5 last:pb-0"
        >
          {/* From this dot to the next one */}
          {i < items.length - 1 && (
            <span aria-hidden="true" className="absolute top-4 -bottom-1 left-1.25 w-0.5 bg-line" />
          )}
          <span
            aria-hidden="true"
            className={cn(
              'mt-1 size-3 shrink-0 rounded-full',
              state === 'next' ? 'border-[1.5px] border-gray' : DOT[tone],
            )}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-break-word">
            <p className={cn('text-label text-ink', state === 'now' && 'font-semibold')}>
              {title}
              {state === 'next' && <VisuallyHidden> ({t('ahead')})</VisuallyHidden>}
            </p>
            {date && <p className="text-small text-muted">{date}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}
