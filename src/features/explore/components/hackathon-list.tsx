'use client'
import { useTranslations } from 'next-intl'
import { HackathonCard } from '@/components/hackathons/hackathon-card'
import { Button } from '@/components/ui/button'
import { Glyph, type GlyphName } from '@/components/ui/glyph'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { Sheet } from '@/components/ui/sheet'
import { StatusPill } from '@/components/ui/status-pill'
import type { HackathonCardItem } from '@/features/hackathons/types'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { CardGrid } from './card-grid'

/** Public hackathons. They have no page for guests: a card opens a sheet with what is announced (P4-S19). */
export function HackathonList({ hackathons }: { hackathons: HackathonCardItem[] }) {
  const { value, show, sheet } = useSheet<HackathonCardItem>()
  return (
    <>
      <CardGrid>
        {hackathons.map((hackathon) => (
          <HackathonCard key={hackathon.id} as="li" hackathon={hackathon} onOpen={() => show(hackathon)} />
        ))}
      </CardGrid>
      {value && <HackathonSheet hackathon={value} {...sheet} />}
    </>
  )
}

function HackathonSheet({ hackathon, ...sheet }: SheetState & { hackathon: HackathonCardItem }) {
  const t = useTranslations('hackathons')
  const tUi = useTranslations('ui')
  const { title, summary, status, dates, registrationUntil, teams, partners } = hackathon
  const facts: [GlyphName, string | null][] = [
    ['calendar', dates],
    ['clock', registrationUntil && t('registrationUntil', { date: registrationUntil })],
    ['users', teams === null ? null : t('teamsCount', { n: teams })],
  ]
  return (
    <Sheet
      {...sheet}
      art="trophy"
      title={title}
      description={summary}
      footer={
        <Button variant="ghost" block onClick={sheet.onClose}>
          {tUi('close')}
        </Button>
      }
      data-testid="hackathon-sheet"
    >
      <div className="flex flex-col items-start gap-4">
        <StatusPill kind="hackathon_status" status={status} label={t(`status.${status}`)} />
        <ul className="flex flex-col gap-3">
          {facts.map(
            ([glyph, words]) =>
              words && (
                <li key={glyph} className="flex items-start gap-3 text-body">
                  <Glyph name={glyph} size={20} className="mt-0.5 shrink-0 text-muted" />
                  <span className="min-w-0 wrap-break-word">{words}</span>
                </li>
              ),
          )}
        </ul>
        {partners.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-small-strong text-muted">{t('partners')}</h3>
            <PartnerSeals partners={partners} aria-label={t('partners')} />
          </div>
        )}
      </div>
    </Sheet>
  )
}
