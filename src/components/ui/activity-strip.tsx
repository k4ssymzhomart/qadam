import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useId, type ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'
import { Art } from './art'
import { Glyph } from './glyph'
import { VisuallyHidden } from './visually-hidden'

export type ActivityDayState = 'confirmed' | 'planned' | 'none'
export type ActivityDay = {
  /** ISO date `YYYY-MM-DD`: the key, compared with `today` */
  date: string
  /** Server-formatted full date for the accessible label: «Вт, 10 декабря» (docs/02 §8.4) */
  label: string
  /** Server-formatted short weekday under the peg: «вт». Client code never formats kk dates. */
  weekday: string
  state: ActivityDayState
}

type Own = {
  /** The seven days of this week */
  days: ActivityDay[]
  /** ISO date of today: a 2 px ink ring around its peg */
  today?: string
  /** «На этой неделе: 3» */
  title: string
  /** The week's list */
  href?: string
  className?: string
}
type ActivityStripProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'children'>

const PEG: Record<ActivityDayState, string> = {
  confirmed: 'bg-violet text-white',
  planned: 'bg-lilac',
  none: 'bg-mist',
}
const DAY_LABEL = { confirmed: 'dayConfirmed', planned: 'dayPlanned', none: 'dayNone' } as const

/** Fammy week strip as this week's schedule, never a streak (docs/02 §5.6.6, §1.5). */
export function ActivityStrip({ days, today, title, href, className, ...rest }: ActivityStripProps) {
  const t = useTranslations('ui')
  const titleId = useId()
  const header = (
    <>
      <Art name="plan" size={28} />
      <span id={titleId} className="min-w-0 flex-1 text-body-strong underline-offset-4 group-hover:underline">
        {title}
      </span>
      {href !== undefined && <Glyph name="chevron-right" size={20} className="shrink-0 text-gray" />}
    </>
  )
  return (
    <div className={cn('flex flex-col gap-3', className)} {...rest}>
      {href !== undefined ? (
        <Link href={href} className="group flex min-h-11 items-center gap-3 rounded-field">
          {header}
        </Link>
      ) : (
        <div className="flex min-h-9 items-center gap-3">{header}</div>
      )}
      {/* Seven 36 pegs: a 51 pitch across the 342 mobile column, 32 pegs below 360 px (docs/02 §5.6.6, §2.10).
          Large text makes them shrink instead of leaving the page. */}
      <ol aria-labelledby={titleId} className="flex justify-between gap-1">
        {days.map((day) => {
          const isToday = day.date === today
          return (
            <li
              key={day.date}
              aria-current={isToday ? 'date' : undefined}
              className="flex w-9 min-w-0 flex-col items-center gap-1.5 max-[359px]:w-8"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex aspect-square w-full items-center justify-center rounded-full',
                  PEG[day.state],
                  isToday && 'outline-2 outline-offset-2 outline-ink',
                )}
              >
                {day.state === 'confirmed' && <Glyph name="check" size={16} />}
                {day.state === 'planned' && <span className="size-1.5 rounded-full bg-violet" />}
              </span>
              <span aria-hidden="true" className="text-small text-muted">
                {day.weekday}
              </span>
              <VisuallyHidden>{t(DAY_LABEL[day.state], { day: day.label })}</VisuallyHidden>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
