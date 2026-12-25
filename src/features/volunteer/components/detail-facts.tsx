import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Glyph, type GlyphName } from '@/components/ui/glyph'
import { Ring } from '@/components/ui/ring'
import { TextLink } from '@/components/ui/text-link'
import { OrganiserLine } from '@/components/volunteer/organiser-line'
import { cn } from '@/lib/cn'
import type { InitiativeDetail } from '../queries'
import type { JoinState } from '../types'
import { CopyAddress } from './copy-address'

/** Before it starts: free places and the rule about cancelling still help somebody decide */
const JOINABLE: readonly JoinState[] = ['open', 'waitlist', 'full', 'unconfirmed', 'ineligible']
const isAhead = ({ state, canLeave }: InitiativeDetail) => JOINABLE.includes(state) || canLeave
/** The meeting link comes with joining */
const LINK_LATER: readonly JoinState[] = ['open', 'waitlist', 'full', 'unconfirmed', 'waitlisted']

function Fact({ glyph, children }: { glyph: GlyphName; children: ReactNode }) {
  return (
    <li className="@container flex items-start gap-3">
      <Glyph name={glyph} size={20} className="mt-0.5 shrink-0 text-muted" />
      {/* As in EventCard: hyphens for large text only */}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 text-body wrap-break-word @max-[14rem]:hyphens-auto">
        {children}
      </div>
    </li>
  )
}

/** «14 из 20 мест» with its ring: 60 among the facts, 76 beside them from 1200 px (docs/02 §7.7). */
export function Places({ detail, size }: { detail: InitiativeDetail; size: 60 | 76 }) {
  const t = useTranslations('volunteer')
  const { capacity, taken } = detail
  if (capacity === null) return null
  const left = Math.max(capacity - taken, 0)
  return (
    <div className="@container flex flex-wrap items-start gap-x-4 gap-y-2" data-testid="initiative-places">
      <Ring value={taken} max={capacity} size={size} label={t('detail.signedUp')} />
      <div className={cn('flex min-w-0 flex-col gap-0.5 @max-[14rem]:hyphens-auto', size === 60 ? 'pt-2' : 'pt-4')}>
        <p className="text-body-strong">{t('feed.placesTaken', { taken, capacity })}</p>
        {isAhead(detail) && (
          <p className="text-small text-muted">{left > 0 ? t('detail.freePlaces', { n: left }) : t('full')}</p>
        )}
      </div>
    </div>
  )
}

/** Where, how many, who and for whom. Never who takes part (N9). */
export function DetailFacts({ detail }: { detail: InitiativeDetail }) {
  const t = useTranslations('volunteer')
  const { state, format, location, onlineUrl, capacity, organiser, curator, gradeMin, gradeMax } = detail
  // An open end reads as the first or the last grade (`initiatives_grade_min_ck`)
  const [from, to] = [gradeMin ?? 1, gradeMax ?? 12]
  return (
    <ul className="flex flex-col gap-5 border-t border-line pt-6 lg:border-0 lg:pt-0" data-testid="initiative-facts">
      {location && (
        <Fact glyph="map-pin">
          <p>{location}</p>
          <CopyAddress address={location} />
        </Fact>
      )}
      {format !== 'offline' && (onlineUrl || LINK_LATER.includes(state)) && (
        <Fact glyph="link">
          {onlineUrl ? (
            <TextLink href={onlineUrl} external className="-my-2.5" data-testid="initiative-online-link">
              {t('detail.openLink')}
            </TextLink>
          ) : (
            <p className="text-muted">{t('detail.linkAfterJoin')}</p>
          )}
        </Fact>
      )}
      {capacity === null ? (
        <Fact glyph="users">
          <p>{t('noLimit')}</p>
        </Fact>
      ) : (
        <li className="lg:hidden">
          <Places detail={detail} size={60} />
        </li>
      )}
      {organiser.kind === 'person' && curator && (
        <li className="flex items-center gap-3">
          <Avatar name={curator} size={24} decorative className="-mx-0.5" />
          <p className="min-w-0 text-body wrap-break-word">{t('detail.curator', { name: curator })}</p>
        </li>
      )}
      {(organiser.kind === 'school' || organiser.kind === 'student') && (
        <Fact glyph="users">
          <OrganiserLine organiser={organiser} className="text-body text-ink" />
        </Fact>
      )}
      {(gradeMin !== null || gradeMax !== null) && state !== 'ineligible' && (
        <Fact glyph="info">
          <p>{from === to ? t('gradeLimitOne', { grade: from }) : t('gradeLimit', { from, to })}</p>
        </Fact>
      )}
      {isAhead(detail) && state !== 'ineligible' && state !== 'full' && (
        <Fact glyph="clock">
          <p>{t('detail.cancelRule')}</p>
        </Fact>
      )}
    </ul>
  )
}
