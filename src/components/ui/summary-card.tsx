import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Card } from './card'
import { ProgressBar } from './progress-bar'

export type SummaryStat = { label: string; value: string | number }

type Own = {
  /** Confirmed total only (docs/02 §8.1): «24» */
  value: string | number
  /** «ч» */
  unit: string
  /** «волонтёрства» */
  label: string
  /** Confirmed `value` in violet, `pending` as a lilac-2 segment, and a caption such as «Ждёт подтверждения: 3 ч» */
  progress?: { value: number; pending?: number; max: number; caption: string }
  /** One line in the place of the bar, e.g. how the first hours get here */
  note?: ReactNode
  stats: [SummaryStat, SummaryStat, SummaryStat]
  /** A `TextLink` */
  action?: ReactNode
  className?: string
}
type SummaryCardProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children' | 'title'>

/** Fammy summary card [F1.2] (docs/02 §5.6.2): mist, padding 18, gap 14. Counts confirmed hours only. */
export function SummaryCard({
  value,
  unit,
  label,
  progress,
  note,
  stats,
  action,
  className,
  ...rest
}: SummaryCardProps) {
  const headlineId = useId()
  const captionId = useId()
  return (
    <Card tone="mist" padding={18} className={className} {...rest}>
      <p id={headlineId} className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-title tabular-nums">{value}</span>{' '}
        <span className="text-label text-muted">
          {unit} {label}
        </span>
      </p>
      {progress && (
        <div className="flex flex-col gap-2">
          <ProgressBar
            value={progress.value}
            pending={progress.pending}
            max={progress.max}
            aria-labelledby={headlineId}
            aria-describedby={captionId}
          />
          <p id={captionId} className="text-small text-muted">
            {progress.caption}
          </p>
        </div>
      )}
      {note != null && <p className="text-small text-muted">{note}</p>}
      {/* Equal columns; a word that needs more room (a Kazakh label at 320 px, 200 % text) moves its column down */}
      <dl className="flex flex-wrap gap-3">
        {stats.map((stat, i) => (
          <div key={i} className="flex min-w-min flex-[1_1_4.25rem] flex-col gap-0.5">
            <dt className="text-small text-muted">{stat.label}</dt>
            <dd className="text-body-strong tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>
      {action != null && <div>{action}</div>}
    </Card>
  )
}
