'use client'
import { useTranslations } from 'next-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { Sheet } from '@/components/ui/sheet'
import { Tag } from '@/components/ui/tag'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import type { AuthorCard, WorkPage } from '../types'

/**
 * Who has made the work, as the database signs it for this reader. Only a name opens the small card (docs/01 §6.9): a
 * pseudonym or an anonymous work leads nowhere, or it would tell who is behind it.
 */
export function WorkAuthor({
  work: { author, authorCard, school },
}: {
  work: Pick<WorkPage, 'author' | 'authorCard' | 'school'>
}) {
  const t = useTranslations('projects')
  const tSignature = useTranslations('privacy.signature')
  const card = useSheet<AuthorCard>()
  return (
    <>
      {/* Alone in its group, so without a divider */}
      <div>
        <ListRow
          leading={
            author === null ? (
              <span aria-hidden="true" className="size-10 rounded-full bg-mist" />
            ) : (
              <Avatar name={author} preset={authorCard?.avatar ?? undefined} size={40} decorative />
            )
          }
          label={
            authorCard ? (
              <>
                <span aria-hidden="true">{author}</span>
                {/* Heard alone, a name does not say what the button is for */}
                <span className="sr-only">{t('aboutAuthor', { name: authorCard.name })}</span>
              </>
            ) : (
              (author ?? tSignature('hidden'))
            )
          }
          sublabel={school}
          onClick={authorCard ? () => card.show(authorCard) : undefined}
          data-testid="work-author"
        />
      </div>
      {card.value && <AuthorSheet {...card.sheet} author={card.value} />}
    </>
  )
}

function AuthorSheet({ author, ...sheet }: SheetState & { author: AuthorCard }) {
  const t = useTranslations('profile')
  const tUi = useTranslations('ui')
  return (
    <Sheet
      {...sheet}
      title={
        <span className="flex items-center gap-4">
          <Avatar name={author.name} preset={author.avatar ?? undefined} size={56} decorative />
          <span className="min-w-0 wrap-anywhere">{author.name}</span>
        </span>
      }
      description={author.grade ?? undefined}
      footer={
        <Button variant="soft" size="lg" block data-autofocus onClick={sheet.onClose}>
          {tUi('close')}
        </Button>
      }
      data-testid="author-card"
    >
      {author.skills.length > 0 && (
        <>
          <h3 className="mb-2 text-label">{t('skills')}</h3>
          <ul className="flex flex-wrap gap-2">
            {author.skills.map((skill) => (
              <li key={skill} className="max-w-full">
                <Tag label={skill} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
