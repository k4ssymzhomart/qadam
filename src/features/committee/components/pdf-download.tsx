'use client'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { ExportProblem } from '@/features/export/components/export-problem'
import { useExportDownload } from '@/features/export/use-export-download'

/**
 * «Скачать PDF» for the bar of `PortfolioView`: the file comes at once, there is no sheet (P5-S12) [F5.4]. Each one is a view
 * of its own that the student reads about. A refusal takes the whole width of the bar, above both buttons.
 */
export function PdfDownload({ studentId }: { studentId: string }) {
  const t = useTranslations('committee')
  const tExport = useTranslations('export')
  const { busy, error, start } = useExportDownload()
  const bar = useRef<HTMLDivElement>(null)
  const download = () => void start(`/api/export/students/${studentId}?format=pdf`)
  const retry = () => {
    // «Повторить» goes with the notice; this button carries on
    bar.current?.querySelector<HTMLElement>(':scope > button')?.focus({ preventScroll: true })
    download()
  }
  return (
    <div ref={bar} className="contents">
      {error && <ExportProblem error={error} onRetry={retry} className="order-first col-span-full" />}
      {/* Not `loading`, which shows a ring instead of the words. It keeps the focus, and a second tap is idle. */}
      <Button block aria-disabled={busy || undefined} onClick={download} data-testid="portfolio-download-pdf">
        {busy ? tExport('preparing') : t('downloadPdf')}
      </Button>
      <VisuallyHidden role="status">{busy && tExport('preparing')}</VisuallyHidden>
    </div>
  )
}
