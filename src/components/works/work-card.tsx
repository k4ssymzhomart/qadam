import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { Art } from '@/components/ui/art'
import { Avatar } from '@/components/ui/avatar'
import { CARD_LINK, Card } from '@/components/ui/card'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import type { ArtName } from '@/config/art'
import { roleLabel, rolePreset } from '@/features/teams/roles'
import type { WorkCardItem, WorkType } from '@/features/works/types'
import { cn } from '@/lib/cn'
import { WorkCover } from './work-cover'

type WorkCardProps = {
  work: WorkCardItem
  /** mine: the status instead of the author and the tick · school, public: reviewed works of others */
  context: 'mine' | 'school' | 'public'
  titleAs?: 'h2' | 'h3'
  /** `li` inside a list */
  as?: 'div' | 'li'
}

const ART: Record<WorkType, ArtName> = { project: 'rocket', research: 'search-speech' }

// Grey parts are white on the mist card and mist on the white one of the desktop pages (as in `EventCard`)
const GREY = 'bg-white lg:not-in-data-[surface=white]:bg-mist'
const GREY_TAG = cn(GREY, 'lg:not-in-data-[surface=white]:text-muted')

/**
 * One work (docs/02 §5.7.2). The title is the card's link, stretched over it. The author is text, never a link, and
 * reads exactly as the database resolved it [N5]; a mark never shows here, not even to the author.
 */
export function WorkCard({ work, context, titleAs: Title = 'h3', as }: WorkCardProps) {
  const t = useTranslations('projects')
  const tTeams = useTranslations('teams')
  const tSignature = useTranslations('privacy.signature')
  const locale = useLocale()
  const { id, href, type, title, subject, coverUrl, author, status, meta, wanted } = work
  const mine = context === 'mine'
  const statusLabel = {
    draft: t('status.draft'),
    submitted: t('status.submitted'),
    needs_revision: t('status.needs_revision'),
    reviewed: t('status.reviewed'),
  }
  // A role of our list reads as a word of the sentence; a student's own text stays as it was typed
  const role = wanted && rolePreset(wanted) ? roleLabel(wanted, tTeams).toLocaleLowerCase(locale) : wanted

  const card = (
    <Card
      as="article"
      interactive
      data-testid="work-card"
      data-id={id}
      className="@container isolate h-full gap-3 lg:not-in-data-[surface=white]:bg-white lg:not-in-data-[surface=white]:hover:bg-white lg:not-in-data-[surface=white]:hover:ring-1 lg:not-in-data-[surface=white]:hover:ring-line lg:not-in-data-[surface=white]:hover:ring-inset"
    >
      {coverUrl && <WorkCover src={coverUrl} />}
      {/* The widths of `EventCard`: 17rem is a phone of 320 px, 14rem text at 200 % */}
      <div className="flex items-start gap-3.5 @max-[14rem]:flex-col @max-[14rem]:hyphens-auto">
        {!coverUrl && (
          <span className="flex size-14 shrink-0 items-center justify-center rounded-field bg-lilac">
            <Art name={ART[type]} size={40} />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 @max-[14rem]:w-full">
          <div className="flex flex-wrap gap-1.5">
            <Tag label={type === 'project' ? t('type.project') : t('type.research')} />
            {subject && <Tag tone="swap" label={subject} className={GREY_TAG} />}
          </div>
          <Title className="text-heading wrap-break-word">
            <Link href={href} className={CARD_LINK}>
              <span className="line-clamp-2 @max-[17rem]:line-clamp-3 @max-[14rem]:line-clamp-none">{title}</span>
            </Link>
          </Title>
        </div>
      </div>
      {/* mt-auto on the first of the two: the cards of one row are equally tall, and their last lines stand level */}
      {!mine && (
        <p
          className="mt-auto flex items-center gap-2 text-small text-muted @max-[14rem]:hyphens-auto"
          data-testid="work-card-author"
        >
          {author === null ? (
            <span aria-hidden="true" className={cn('size-6 shrink-0 rounded-full', GREY)} />
          ) : (
            <Avatar name={author} size={24} decorative />
          )}
          <span className="min-w-0 wrap-anywhere">{author ?? tSignature('hidden')}</span>
        </p>
      )}
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-3 gap-y-2 @max-[14rem]:hyphens-auto empty:hidden',
          mine && 'mt-auto',
        )}
      >
        {mine ? (
          status && (
            <StatusPill
              kind="work_status"
              status={status}
              label={statusLabel[status]}
              className={cn('@max-[14rem]:rounded-option', status === 'draft' && GREY)}
              data-testid="work-card-status"
            />
          )
        ) : (
          <VerifiedBadge size={16} label />
        )}
        {meta && <span className="text-small text-muted">{meta}</span>}
        {role && <Tag tone="swap" label={t('wanted', { role })} className={GREY_TAG} />}
      </div>
    </Card>
  )
  return as === 'li' ? <li>{card}</li> : card
}
