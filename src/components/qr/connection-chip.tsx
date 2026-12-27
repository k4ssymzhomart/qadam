'use client'
import { useTranslations } from 'next-intl'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { LATENCY_FAIR_MS, LATENCY_GOOD_MS } from '@/features/launch/config'
import { cn } from '@/lib/cn'

type ConnectionChipProps = {
  /** From the decoded frame to the answer of the last scan; `null` before the first one */
  ms: number | null
  /** The last question was not answered at all */
  failed?: boolean
}

/** How quickly the server answered (docs/04 §4.7), for the bar of `ScannerView`: a dot, the number, and the same in words. */
export function ConnectionChip({ ms, failed = false }: ConnectionChipProps) {
  const t = useTranslations('launch.scan')
  if (ms === null && !failed) return null
  const time = ms === null ? 0 : Math.round(ms)
  const [dot, words] =
    failed || ms === null
      ? ['bg-danger', t('timeoutTitle')]
      : ms < LATENCY_GOOD_MS
        ? ['bg-success', t('connGood', { ms: time })]
        : ms < LATENCY_FAIR_MS
          ? ['bg-warning', t('connSlow', { ms: time })]
          : ['bg-danger', t('connBad', { ms: time })]
  return (
    <p className="flex min-h-11 shrink-0 items-center text-small tabular-nums">
      <span aria-hidden="true" className="flex items-center gap-1.5">
        <span className={cn('size-2 rounded-full', dot)} />
        {ms === null ? '—' : t('latency', { ms: time })}
      </span>
      <VisuallyHidden>{words}</VisuallyHidden>
    </p>
  )
}
