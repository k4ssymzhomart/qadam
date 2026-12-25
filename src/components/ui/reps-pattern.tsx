import { cn } from '@/lib/cn'

const SCALE = { sm: 'reps-sm', md: 'reps-md', lg: 'reps-lg' } as const
const QUIET = {
  none: '',
  bottom: 'reps-quiet-bottom',
  start: 'reps-quiet-start',
  end: 'reps-quiet-end',
  center: 'reps-quiet-center',
} as const

/** The Reps pattern layer (docs/02 §3.5, §5.1.4). The parent is `relative isolate overflow-hidden bg-violet`
 * with data-surface="violet". */
export function RepsPattern({
  scale,
  quiet = 'none',
  className,
}: {
  scale: keyof typeof SCALE
  quiet?: keyof typeof QUIET
  /** layout only, e.g. `lg:hidden` to switch scales at a breakpoint */
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn('pattern-reps absolute inset-0 -z-10', SCALE[scale], QUIET[quiet], className)}
    />
  )
}
