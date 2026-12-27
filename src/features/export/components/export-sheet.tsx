'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ArtName } from '@/config/art'
import { Button } from '@/components/ui/button'
import { ChoiceTile } from '@/components/ui/choice-tile'
import { Sheet } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/cn'
import type { ExportFormat, ExportOption } from '../types'
import { useExportDownload } from '../use-export-download'
import { ExportProblem } from './export-problem'

export type ExportSheetProps = {
  open: boolean
  onClose: () => void
  onAfterClose?: () => void
  /** What the file holds, in words: «Моё портфолио», «Участники: {title}» */
  scope: string
  /** The first one is chosen */
  formats: ExportOption[]
  /** «Каждая выгрузка записывается»: only for a committee */
  footnote?: boolean
}

const ART: Record<ExportFormat, ArtName> = { pdf: 'document', xlsx: 'chart-card', csv: 'clipboard' }

/**
 * «Экспорт» (docs/02 §7.23): a format, then the file. It may stand anywhere, also in a card or a hidden part of the page:
 * from the first opening on it lives in <body>.
 */
export function ExportSheet({ onAfterClose, ...props }: ExportSheetProps) {
  const [opened, setOpened] = useState(props.open)
  const [round, setRound] = useState(0) // every opening starts with the first format and without the last refusal
  if (props.open && !opened) setOpened(true)
  if (!opened || typeof document === 'undefined') return null
  return createPortal(
    <ExportForm
      key={round}
      {...props}
      onAfterClose={() => {
        setRound((n) => n + 1)
        onAfterClose?.()
      }}
    />,
    document.body,
  )
}

function ExportForm({ open, onClose, onAfterClose, scope, formats, footnote = false }: ExportSheetProps) {
  const t = useTranslations('export')
  const ui = useTranslations('ui')
  const hints: Record<ExportFormat, string> = { pdf: t('hint.pdf'), xlsx: t('hint.xlsx'), csv: t('hint.csv') }
  const [format, setFormat] = useState(formats[0]?.value)
  const { busy, error, start, cancel } = useExportDownload(onClose)
  const button = useRef<HTMLDivElement>(null)
  const download = () => {
    const chosen = formats.find(({ value }) => value === format)
    if (chosen && open) void start(chosen.url)
  }
  const retry = () => {
    // «Повторить» goes with the notice; the button carries on
    button.current?.querySelector('button')?.focus({ preventScroll: true })
    download()
  }
  // However the sheet closes, the file is no longer wanted.
  useEffect(() => (open ? cancel : undefined), [open, cancel])

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onAfterClose={onAfterClose}
      art="document"
      title={t('title')}
      description={scope}
      footer={
        <>
          {/* Not `loading`: its small ring would turn under the large one. It keeps the focus, and a second tap is idle. */}
          <div ref={button} className="contents">
            <Button block aria-disabled={busy || undefined} onClick={download} data-testid="export-download">
              {t('download')}
            </Button>
          </div>
          <Button variant="ghost" block onClick={onClose} data-testid="export-cancel">
            {ui('cancel')}
          </Button>
          {footnote && <p className="text-small text-muted">{t('footnote')}</p>}
        </>
      }
      data-testid="export-sheet"
    >
      {/* Both in one cell: the sheet keeps its height while the file is being made. */}
      <div className="grid *:col-start-1 *:row-start-1">
        <fieldset className={cn('@container min-w-0', busy && 'invisible')}>
          <legend className="mb-2 text-small text-muted">{t('format')}</legend>
          {/* One below the other where large text leaves no room for a word */}
          <div className="grid grid-cols-2 gap-2 @max-[13rem]:grid-cols-1">
            {formats.map(({ value }) => (
              <ChoiceTile
                key={value}
                variant="stack"
                name="export-format"
                value={value}
                art={ART[value]}
                label={
                  <>
                    {value.toUpperCase()} <span className="block text-small text-muted">{hints[value]}</span>
                  </>
                }
                selected={value === format}
                onChange={() => setFormat(value)}
                data-testid={`export-format-${value}`}
              />
            ))}
          </div>
        </fieldset>
        <div role="status" className="pointer-events-none flex flex-col items-center justify-center gap-3 text-center">
          {busy && (
            <>
              <Spinner decorative />
              <p className="text-body text-ink" data-testid="export-preparing">
                {t('preparing')}
              </p>
            </>
          )}
        </div>
      </div>
      {error && <ExportProblem error={error} onRetry={retry} />}
    </Sheet>
  )
}
