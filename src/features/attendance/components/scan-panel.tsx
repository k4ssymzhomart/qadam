'use client'
import { useTranslations } from 'next-intl'
import { ScannerView, type ScannerLabels } from '@/components/qr/scanner-view'
import { Button } from '@/components/ui/button'
import { Glyph, type GlyphName } from '@/components/ui/glyph'
import { ListRow } from '@/components/ui/list-row'
import type { FeedbackTone } from '../types'

export type ScanResult = {
  id: number
  tone: FeedbackTone
  /** The person as this organiser knows them, or what was wrong with the code */
  label: string
  detail: string | null
  userId: string | null
  /** «Добавить»: a student of the school who is not on the list yet */
  onAdd?: () => void
}

const GLYPH: Record<FeedbackTone, GlyphName> = {
  success: 'check',
  info: 'info',
  warning: 'alert',
  error: 'x-circle',
}
const INK: Record<FeedbackTone, string> = {
  success: 'text-success-ink',
  info: 'text-muted',
  warning: 'text-warning-ink',
  error: 'text-danger-ink',
}

function useScannerLabels(): ScannerLabels {
  const s = useTranslations('scan')
  const a = useTranslations('attendance')
  return {
    explainerTitle: s('camera.title'),
    explainerBody: a('cameraBody'),
    allow: s('camera.allow'),
    hint: a('scanHint'),
    view: s('camera.view'),
    starting: s('camera.starting'),
    checking: s('camera.checking'),
    slow: s('camera.slow'),
    torch: s('camera.torch'),
    denied: s('camera.denied'),
    deniedIphone: s('camera.iphone'),
    deniedAndroid: s('camera.android'),
    retry: s('camera.retry'),
    busy: s('camera.busy'),
    noCamera: a('noCamera'),
    unsupported: s('camera.unsupported'),
    failed: s('camera.failed'),
    offline: s('paused'),
    offlineBody: s('pausedBody'),
    safariTip: s('camera.safariTip'),
  }
}

type ScanPanelProps = {
  onDecode: (text: string) => Promise<boolean>
  paused: boolean
  marked: number
  total: number
  results: readonly ScanResult[]
  /** When this person was marked, «10:02» */
  timeOf: (userId: string | null) => string | null
  /** An answer to «Добавить» is on its way */
  adding: boolean
  /** Not on a computer */
  camera: boolean
}

/** «Сканер»: the camera, how many are here, and the last five answers (P3-S13). A computer has the list instead. */
export function ScanPanel({ onDecode, paused, marked, total, results, timeOf, adding, camera }: ScanPanelProps) {
  const t = useTranslations('attendance')
  const labels = useScannerLabels()
  return (
    <div className="mx-auto flex w-full max-w-column flex-col gap-4 lg:mx-0 lg:max-w-none">
      {camera && (
        <div className="lg:hidden" data-testid="attendance-scanner">
          <ScannerView
            mode="attendance"
            title={t('board.scanner')}
            labels={labels}
            onDecode={onDecode}
            paused={paused}
          />
        </div>
      )}
      <p className="hidden text-body text-muted lg:block" data-testid="attendance-scan-on-phone">
        {t('board.scanOnPhone')}
      </p>
      <p className="text-heading tabular-nums" data-testid="attendance-counter">
        {t('counter', { n: marked, total })}
      </p>
      {results.length > 0 && (
        <section aria-label={t('lastResults')}>
          <ul data-testid="attendance-last-results">
            {results.map((result) => (
              <ListRow
                key={result.id}
                as="li"
                data-tone={result.tone}
                leading={<Glyph name={GLYPH[result.tone]} size={24} className={INK[result.tone]} />}
                label={result.label}
                sublabel={result.detail}
                value={result.tone === 'success' && <span className="tabular-nums">{timeOf(result.userId)}</span>}
                trailing={result.onAdd ? 'button' : 'none'}
                trailingContent={
                  result.onAdd && (
                    <Button
                      variant="soft"
                      size="sm"
                      loading={adding}
                      onClick={result.onAdd}
                      data-testid="attendance-scan-add"
                    >
                      {t('add')}
                    </Button>
                  )
                }
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
