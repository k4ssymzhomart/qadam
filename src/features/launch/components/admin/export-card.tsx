'use client'
import { useTranslations } from 'next-intl'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { ExportProblem } from '@/features/export/components/export-problem'
import { useExportDownload } from '@/features/export/use-export-download'
import { formatClock } from '../../time'
import { useLive } from './live-campaign'

/** «Экспорт» (P6-S5) [F5.4]: a table of the coupons without names, and the numbers as they stand on the page. */
export function ExportCard({ slug, alone }: { slug: string; /** No card beside it on a tablet */ alone: boolean }) {
  const t = useTranslations('launch.admin')
  const tExport = useTranslations('export')
  const { stats } = useLive()
  const { busy, error, start } = useExportDownload()
  const csv = () => void start(`/api/export/campaigns/${slug}?format=csv`)

  const json = () => {
    if (!stats) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `campaign-${slug}-stats-${formatClock(stats.server_time).replace(':', '')}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000) // Safari reads it a moment later
  }
  return (
    <BentoCard
      span={4}
      title={t('cardExport')}
      className={alone ? 'md:col-span-2' : undefined}
      data-testid="campaign-export"
    >
      {error && <ExportProblem error={error} onRetry={csv} />}
      <div className="flex flex-wrap gap-3">
        {/* Not `loading`, which shows a ring instead of the words. It keeps the focus, and a second tap is idle. */}
        <Button
          variant="soft"
          size="md"
          aria-disabled={busy || undefined}
          onClick={csv}
          data-testid="campaign-export-csv"
        >
          {busy ? tExport('preparing') : t('export')}
        </Button>
        <Button variant="soft" size="md" disabled={!stats} onClick={json} data-testid="campaign-export-json">
          {t('exportStats')}
        </Button>
      </div>
      <VisuallyHidden role="status">{busy && tExport('preparing')}</VisuallyHidden>
      <p className="text-small text-muted">{t('exportNote')}</p>
    </BentoCard>
  )
}
