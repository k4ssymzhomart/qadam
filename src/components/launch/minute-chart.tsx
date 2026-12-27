import { useTranslations } from 'next-intl'
import { formatClock } from '@/features/launch/time'
import type { LiveStats } from '@/features/launch/types'
import { toMs } from '@/lib/almaty'
import { cn } from '@/lib/cn'

type MinuteChartProps = {
  /** `issued_per_minute` of `campaign_live_stats`: a minute without a coupon has no row */
  rows: LiveStats['issued_per_minute']
  /** `server_time` of the same answer */
  now: string
  className?: string
}

const MINUTE = 60_000
/** Thirty minutes back from 12:41:20 begin in the minute 12:11 and touch 31 of them */
const COLUMNS = 31

/** How many coupons went out in each of the last 30 minutes (docs/04 §12.2). The sentence under it says it in numbers. */
export function MinuteChart({ rows, now, className }: MinuteChartProps) {
  const t = useTranslations('launch.stats')
  const minuteOf = (time: string) => Math.floor(toMs(time) / MINUTE)
  const issued = new Map(rows.map(({ minute, n }) => [minuteOf(minute), n]))
  const first = minuteOf(now) - COLUMNS + 1
  const columns = Array.from({ length: COLUMNS }, (_, index) => {
    const minute = first + index
    return { at: formatClock(minute * MINUTE), n: issued.get(minute) ?? 0 }
  })
  const total = columns.reduce((sum, { n }) => sum + n, 0)
  const top = columns.reduce((best, column) => (column.n > best.n ? column : best))
  const numbers =
    total === 0
      ? t('curveEmpty')
      : t('curveLabel', { from: columns[0]!.at, to: formatClock(now), total, max: top.n, at: top.at })

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <p className="text-label text-muted">{t('curve')}</p>
      <div role="img" aria-label={numbers} className="flex flex-col gap-2">
        <div className="flex h-16 border-b border-line">
          {columns.map(({ at, n }) => (
            // the whole height answers to the mouse, not only the bar; `px-px`: 2 px of white between two bars
            <div key={at} title={n > 0 ? `${at} · ${n}` : undefined} className="flex min-w-0 flex-1 items-end px-px">
              {n > 0 && (
                <div
                  style={{ height: `${(n / top.n) * 100}%` }}
                  className="mx-auto min-h-0.5 w-full max-w-6 rounded-t-check bg-violet"
                />
              )}
            </div>
          ))}
        </div>
        <p className="text-small text-muted">{numbers}</p>
      </div>
    </div>
  )
}
