import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Art } from '@/components/ui/art'
import { CARD_LINK, Card } from '@/components/ui/card'
import { Glyph } from '@/components/ui/glyph'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { StatusPill } from '@/components/ui/status-pill'
import { assertArtOnViolet } from '@/config/art'
import type { HackathonCardItem } from '@/features/hackathons/types'
import { cn } from '@/lib/cn'

type HackathonCardProps = {
  hackathon: HackathonCardItem
  titleAs?: 'h2' | 'h3'
  /** `li` inside a list */
  as?: 'div' | 'li'
  /** The card is a button: a guest has no page to go to, the showcase opens a sheet */
  onOpen?: () => void
}

const TROPHY = 96
/**
 * The pattern ends with the trophy: its quiet part is a share of the card's height, and the small words must not stand on
 * a mark in a tall card either (docs/02 §3.5). In px, because the trophy does not grow with the text.
 */
const PATTERN = '*:first:bottom-auto *:first:h-[196px]'

/** A hackathon (docs/02 §5.7.4): violet on every page, the trophy at the top, white words in the quiet lower part. */
export function HackathonCard({ hackathon, titleAs: Title = 'h3', as, onOpen }: HackathonCardProps) {
  const t = useTranslations('hackathons')
  const { id, href, title, status, dates, teamSize, registrationUntil, partners } = hackathon
  assertArtOnViolet('trophy', TROPHY)
  // `text-wrap` as in `CARD_TITLE`
  const words = <span className="line-clamp-3 text-wrap @max-[14rem]:line-clamp-none">{title}</span>
  const card = (
    <Card
      as="article"
      tone="violet"
      quiet="bottom"
      interactive
      data-testid="hackathon-card"
      data-id={id}
      className={cn('@container h-full gap-3 p-5', PATTERN, onOpen && 'motion-safe:has-[button:active]:scale-[.99]')}
    >
      <div className="flex items-start justify-between gap-3 @max-[14rem]:flex-col-reverse @max-[14rem]:hyphens-auto">
        <StatusPill
          onViolet
          kind="hackathon_status"
          status={status}
          label={t(`status.${status}`)}
          className="@max-[14rem]:rounded-option" // five short lines: the corners of a pill would cut the letters
          data-testid="hackathon-card-status"
        />
        <Art name="trophy" size={TROPHY} />
      </div>
      <div className="mt-auto flex flex-col gap-1 @max-[14rem]:hyphens-auto">
        <p className="text-small-strong">{t('overline', { dates })}</p>
        <Title className="text-heading wrap-break-word">
          {onOpen ? (
            <button type="button" aria-haspopup="dialog" onClick={onOpen} className={cn(CARD_LINK, 'block text-left')}>
              {words}
            </button>
          ) : (
            <Link href={href} className={CARD_LINK}>
              {words}
            </Link>
          )}
        </Title>
      </div>
      {(teamSize || registrationUntil) && (
        <div className="flex flex-col gap-1 text-label @max-[14rem]:hyphens-auto">
          {teamSize && (
            <p>{teamSize.min === teamSize.max ? t('teamSizeExact', { n: teamSize.max }) : t('teamSize', teamSize)}</p>
          )}
          {registrationUntil && (
            <p className="flex items-start gap-1.5">
              <Glyph name="clock" size={16} className="mt-0.5 shrink-0" />
              <span className="min-w-0">{t('registrationUntil', { date: registrationUntil })}</span>
            </p>
          )}
        </div>
      )}
      <PartnerSeals
        partners={partners}
        tone="onViolet"
        size={24}
        aria-label={t('partners')}
        className="@max-[14rem]:hyphens-auto"
      />
    </Card>
  )
  return as === 'li' ? <li>{card}</li> : card
}
