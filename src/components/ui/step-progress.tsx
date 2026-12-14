import { useTranslations } from 'next-intl'
import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'

type Own = {
  total: number
  /** 1-based; steps up to and including `current` are filled. */
  current: number
  tone?: 'onViolet' | 'onWhite'
  className?: string
}
export type StepProgressProps = Own & Omit<ComponentPropsWithoutRef<'div'>, keyof Own | 'role' | 'children'>

const DONE = { onViolet: 'bg-white', onWhite: 'bg-ink' } as const
const TODO = { onViolet: 'bg-white/32', onWhite: 'bg-line' } as const

/** Fammy progress dashes (docs/02 §5.3.8): 4 px dashes with a 4 px gap that fill the available width. */
export function StepProgress({ total, current, tone = 'onWhite', className, ...rest }: StepProgressProps) {
  const t = useTranslations('ui')
  const steps = Math.max(1, Math.round(total))
  const now = Math.min(Math.max(1, Math.round(current)), steps)
  const text = t('step', { n: now, total: steps })
  return (
    <div
      role="progressbar"
      aria-label={text}
      aria-valuemin={1}
      aria-valuemax={steps}
      aria-valuenow={now}
      aria-valuetext={text}
      className={cn('flex w-full items-center gap-1', className)}
      {...rest}
    >
      {Array.from({ length: steps }, (_, i) => (
        <span key={i} className={cn('h-1 min-w-0 flex-1 rounded-full', i < now ? DONE[tone] : TODO[tone])} />
      ))}
    </div>
  )
}
