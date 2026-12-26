'use client'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import type { SheetState } from '@/lib/use-sheet'
import type { HackathonPage } from '../types'

type ResultsSheetProps = SheetState & { results: HackathonPage['results'] }

/** «Смотреть итоги»: the places by the name of the team. */
export function ResultsSheet({ results, ...sheet }: ResultsSheetProps) {
  const t = useTranslations('hackathons')
  const tUi = useTranslations('ui')
  return (
    <Sheet
      {...sheet}
      art="trophy"
      title={t('stage.results')}
      footer={
        <Button variant="soft" block onClick={sheet.onClose}>
          {tUi('close')}
        </Button>
      }
      data-testid="results-sheet"
    >
      <ol className="flex flex-col gap-3">
        {results.map(({ rank, team }, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-3 text-body">
            <span className="text-small-strong text-muted">{t('place', { n: rank })}</span>
            <span className="min-w-0 wrap-anywhere">{team}</span>
          </li>
        ))}
      </ol>
    </Sheet>
  )
}
