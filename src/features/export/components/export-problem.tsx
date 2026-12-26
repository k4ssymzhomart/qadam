'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { useMessage } from '@/i18n/use-message'
import type { AppError } from '@/lib/errors'

type ExportProblemProps = { error: AppError; onRetry: () => void; className?: string }

/** «Не получилось» in other words: the title has said that already */
const NOTHING_MORE = ['errors.load', 'errors.generic']

/** Why there is no file, and «Повторить»: in the export sheet, and wherever a file is downloaded without one */
export function ExportProblem({ error, onRetry, className }: ExportProblemProps) {
  const t = useTranslations('export')
  const ui = useTranslations('ui')
  const message = useMessage()
  return (
    <Notice
      tone="danger"
      live="alert"
      title={t('failed')}
      className={className}
      action={
        <Button variant="white" size="md" onClick={onRetry} data-testid="export-retry">
          {ui('retry')}
        </Button>
      }
      data-testid="export-error"
    >
      {!NOTHING_MORE.includes(error.key) && message(error.key, error.values)}
    </Notice>
  )
}
