import { useTranslations } from 'next-intl'
import type { RefObject } from 'react'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { ReviewWork } from '../types'
import { Words } from './words'

const named = ({ name, grade }: ReviewWork['author']) => (grade ? `${name}, ${grade}` : name)

type ReviewWordsProps = {
  work: ReviewWork
  /** Taken back: it has no state any more that would be true */
  withdrawn: boolean
  title: RefObject<HTMLHeadingElement | null>
}

/** What the work is, whose, since when and where it stands. Legal names: only staff of the school gets here (N6). */
export function ReviewWords({ work, withdrawn, title }: ReviewWordsProps) {
  const t = useTranslations('teacher.review')
  const tProjects = useTranslations('projects')
  const tTeams = useTranslations('teams')
  const { team, status } = work
  return (
    <div className="flex flex-col gap-3">
      <div className="@container flex flex-col gap-2">
        <p className="flex flex-wrap gap-1.5">
          <Tag label={work.type === 'project' ? tProjects('type.project') : tProjects('type.research')} />
          {work.subject && <Tag tone="quiet" label={work.subject} />}
        </p>
        <h1
          ref={title}
          tabIndex={-1}
          className="text-title wrap-anywhere outline-none @max-[16rem]:hyphens-auto lg:text-heading"
        >
          {work.title}
        </h1>
      </div>
      <div className="flex flex-col gap-0.5" data-testid="review-author">
        <p className="text-body wrap-anywhere">{team ? team.name : named(work.author)}</p>
        {team && (
          <p className="text-label text-muted wrap-anywhere">
            <VisuallyHidden>{tTeams('members')}: </VisuallyHidden>
            <Words text={team.members.map(named).join(' · ')} />
          </p>
        )}
        {work.submittedOn && <p className="text-label text-muted">{t('submittedOn', { date: work.submittedOn })}</p>}
      </div>
      {!withdrawn && (
        <p className="flex flex-wrap gap-1.5">
          <StatusPill
            kind="work_status"
            status={status}
            label={tProjects(`status.${status}`)}
            data-testid="review-status"
          />
          <Tag tone="quiet" label={tProjects('round', { n: String(work.round) })} data-testid="review-round" />
          {work.defendedOn && (
            <Tag label={tProjects('defendedOn', { date: work.defendedOn })} data-testid="review-defended" />
          )}
        </p>
      )}
      {!withdrawn && status === 'needs_revision' && <p className="text-label text-muted">{t('withStudent')}</p>}
      {!withdrawn && work.askedReviewer && (
        <p className="text-small text-muted" data-testid="review-asked">
          {t('asked', { name: work.askedReviewer })}
        </p>
      )}
    </div>
  )
}
