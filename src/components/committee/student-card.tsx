import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { CARD_LINK, CARD_ON_MIST, Card } from '@/components/ui/card'
import { Glyph } from '@/components/ui/glyph'
import { Tag } from '@/components/ui/tag'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { StudentCardItem } from '@/features/committee/types'
import { cn } from '@/lib/cn'
import { ShortlistToggle, type ShortlistAction } from './shortlist-toggle'
import { StudentCounts } from './student-counts'

type StudentCardProps = {
  student: StudentCardItem
  /** `toggleShortlist`: shows the star */
  star?: ShortlistAction
  onStar?: (on: boolean) => void
  /** The shortlist: «Заметка», «Убрать» as `Button variant="soft" size="sm"`; the card gives them a ground that shows */
  actions?: ReactNode
  titleAs?: 'h2' | 'h3'
  /** `li` inside a list */
  as?: 'div' | 'li'
}

const TAGS = 3
// White on the mist card and mist on the white one of the desktop pages (as in `WorkCard`)
const GREY = 'bg-white lg:not-in-data-[surface=white]:bg-mist lg:not-in-data-[surface=white]:text-muted'
const SOFT =
  '*:data-[variant=soft]:not-hover:bg-white lg:not-in-data-[surface=white]:*:data-[variant=soft]:not-hover:bg-mist'

/**
 * One student of the search or the shortlist (docs/02 §5.7.5): the display name and what the school has confirmed. No
 * legal name, mark or contact has a place here [N6]. The name leads to the portfolio, and opening that writes a line
 * into the audit log: so the link never prefetches.
 */
export function StudentCard({ student, star, onStar, actions, titleAs: Title = 'h3', as }: StudentCardProps) {
  const t = useTranslations('committee')
  const { id, name, avatar, line, tags, counts, saved, note } = student
  const more = tags.length - TAGS

  const card = (
    <Card
      as="article"
      interactive
      data-testid="student-card"
      data-id={id}
      // 14rem, here and below: text at 200 % (as in `WorkCard`)
      className={cn('@container isolate h-full gap-3 @max-[14rem]:*:hyphens-auto', CARD_ON_MIST)}
    >
      {/* The words then go under the picture and the star; 6rem is the same on a phone of 320 px */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3.5 gap-y-2 @max-[14rem]:grid-cols-[1fr_auto] @max-[6rem]:gap-x-0">
        <Avatar name={name} preset={avatar ?? undefined} size={56} decorative className="@max-[6rem]:size-10" />
        <div className="flex min-w-0 flex-col gap-0.5 self-center @max-[14rem]:col-span-2 @max-[14rem]:row-start-2">
          <Title className="text-body-strong wrap-anywhere">
            <Link href={`/committee/students/${id}`} prefetch={false} className={CARD_LINK}>
              {name}
            </Link>
          </Title>
          <p className="text-small text-muted wrap-break-word">{line}</p>
        </div>
        {star && (
          <ShortlistToggle
            studentId={id}
            name={name}
            saved={saved}
            action={star}
            onSaved={onStar}
            className="z-10 -mt-2 -mr-2 @max-[14rem]:col-start-2 @max-[14rem]:row-start-1"
            data-testid="student-card-shortlist"
          />
        )}
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.slice(0, TAGS).map((tag) => (
            <Tag key={tag} tone="swap" label={tag} className={GREY} />
          ))}
          {more > 0 && (
            <span>
              <Tag tone="swap" label={`+${more}`} aria-hidden="true" className={GREY} />
              <VisuallyHidden>{t('moreTags', { n: more })}</VisuallyHidden>
            </span>
          )}
        </div>
      )}
      {note && (
        <p className="flex items-start gap-2 text-label font-normal" data-testid="student-card-note">
          <Glyph name="pencil" size={16} className="mt-0.5 shrink-0 text-muted" />
          <span className="min-w-0 whitespace-pre-line wrap-break-word">
            <VisuallyHidden>{t('note')}: </VisuallyHidden>
            {note}
          </span>
        </p>
      )}
      {/* The cards of one row are equally tall, and their numbers stand level */}
      <StudentCounts counts={counts} className="mt-auto" />
      <VerifiedBadge size={16} label />
      {actions && <div className={cn('relative z-10 flex flex-wrap gap-2 pt-1', SOFT)}>{actions}</div>}
    </Card>
  )
  return as === 'li' ? <li>{card}</li> : card
}
