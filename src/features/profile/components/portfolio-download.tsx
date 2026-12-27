'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ExportSheet } from '@/features/export/components/export-sheet'
import type { ExportOption } from '@/features/export/types'

const FORMATS: ExportOption[] = [
  { value: 'pdf', url: '/api/export/portfolio?format=pdf' },
  { value: 'xlsx', url: '/api/export/portfolio?format=xlsx' },
]

/** «Скачать портфолио (PDF)» (P5-S17) [F5.4, F1.2] */
export function PortfolioDownload({ className }: { className?: string }) {
  const t = useTranslations()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button block onClick={() => setOpen(true)} className={className} data-testid="me-download-portfolio">
        {t('home.downloadPortfolio')}
      </Button>
      <ExportSheet open={open} onClose={() => setOpen(false)} scope={t('export.scope.portfolio')} formats={FORMATS} />
    </>
  )
}
