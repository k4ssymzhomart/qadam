'use client'
import { useTranslations } from 'next-intl'
import { HackathonCard } from '@/components/hackathons/hackathon-card'
import { PlaceRow } from '@/components/hackathons/place-row'
import { Button } from '@/components/ui/button'
import { Glyph, type GlyphName } from '@/components/ui/glyph'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { Sheet } from '@/components/ui/sheet'
import { StatusPill } from '@/components/ui/status-pill'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import type { PublicHackathonCard } from '../types'
import { CardGrid } from './card-grid'

/** Public hackathons. They have no page for guests: a card opens a sheet with what is announced (P4-S19). */
export function HackathonList({ hackathons }: { hackathons: PublicHackathonCard[] }) {
  const { value, show, sheet } = useSheet<PublicHackathonCard>()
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

function HackathonSheet({ hackathon, ...sheet }: SheetState & { hackathon: PublicHackathonCard }) {
  const t = useTranslations('hackathons')
  const tUi = useTranslations('ui')
  const { title, summary, status, dates, registrationUntil, teamSize, teams, partners, results } = hackathon
  const size =
    teamSize && (teamSize.min === teamSize.max ? t('teamSizeExact', { n: teamSize.max }) : t('teamSize', teamSize))
  const facts: [GlyphName, string | null][] = [
    ['calendar', dates],
    ['clock', registrationUntil && t('registrationUntil', { date: registrationUntil })],
    ['users', [size, teams !== null && t('teamsCount', { n: teams })].filter(Boolean).join(' · ')],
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
        {/* Teams by their name; who is in them is not public (docs/01 §7.8) */}
        {results.length > 0 && (
          <div className="flex w-full flex-col gap-2" data-testid="hackathon-results">
            <h3 className="text-body-strong">{t('stage.results')}</h3>
            <ol className="flex flex-col gap-2">
              {results.map(({ rank, team }, i) => (
                <PlaceRow key={i} place={rank} team={team} />
              ))}
            </ol>
          </div>
        )}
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
