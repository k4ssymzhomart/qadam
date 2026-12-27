'use client'
import { useTranslations } from 'next-intl'
import { ShortlistToggle, type ShortlistAction } from '@/components/committee/shortlist-toggle'
import { StudentCounts } from '@/components/committee/student-counts'
import { useStudentLink } from '@/components/committee/student-link'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Tag } from '@/components/ui/tag'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import type { StudentCardItem } from '../types'

type StudentGlanceProps = { student: StudentCardItem; star: ShortlistAction; onClose: () => void }

/**
 * The student of the chosen row, beside the table (docs/02 §6.8). It knows what the row knows and asks the server for
 * nothing: only «Открыть» is a view that the student reads about.
 */
export function StudentGlance({ student, star, onClose }: StudentGlanceProps) {
  const t = useTranslations('committee')
  const tUi = useTranslations('ui')
  const { id, name, avatar, line, tags, counts, saved } = student
  const open = useStudentLink(id)
  return (
    <section
      aria-label={t('glance')}
      className="@container flex max-h-[calc(100dvh-3rem)] flex-col gap-4 overflow-y-auto rounded-card bg-white p-6"
      data-testid="committee-glance"
      data-id={id}
    >
      <div className="flex items-start gap-3.5">
        <Avatar name={name} preset={avatar ?? undefined} size={56} decorative />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 self-center wrap-anywhere">
          <h2 className="text-heading">{name}</h2>
          <p className="text-label font-normal text-muted">{line}</p>
        </div>
        <IconButton
          glyph="close"
          label={tUi('close')}
          onClick={onClose}
          className="-mt-2 -mr-2"
          data-testid="committee-glance-close"
        />
      </div>
      <VerifiedBadge size={16} label />
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <Tag key={tag} label={tag} />
          ))}
        </div>
      )}
      <StudentCounts counts={counts} />
      <div className="flex flex-col gap-2 pt-2">
        <Button block {...open} aria-label={t('openNamed', { name })} data-testid="committee-glance-open">
          {t('open')}
        </Button>
        <ShortlistToggle
          variant="button"
          studentId={id}
          name={name}
          saved={saved}
          action={star}
          data-testid="committee-glance-shortlist"
        />
        <p className="pt-1 text-small text-muted">{t('openNote')}</p>
      </div>
    </section>
  )
}
