import { useTranslations } from 'next-intl'
import type { StatusTone } from '@/components/ui/status-pill'
import { StatusTimeline } from '@/components/ui/status-timeline'
import { Disclosure } from '@/features/hackathons/components/disclosure'
import type { WorkTimelineKind } from '@/features/works/types'
import { cn } from '@/lib/cn'
import type { ReviewWork } from '../types'
import { Words } from './words'

const TONE: Record<WorkTimelineKind, StatusTone> = {
  created: 'neutral',
  submitted: 'info',
  needs_revision: 'warning',
  reviewed: 'success',
  defended: 'success',
}

type ReviewHistoryProps = { work: Pick<ReviewWork, 'history' | 'timeline' | 'status'>; className?: string }

/** Every round so far, newest first: what was decided, the mark and the words (P5-S3). Beside the work also as a timeline. */
export function ReviewHistory({ work: { history, timeline, status }, className }: ReviewHistoryProps) {
  const t = useTranslations('teacher.review')
  const tProjects = useTranslations('projects')
  if (history.length === 0) return null // the only date of a first round stands in the words above
  // When the student has begun is nobody's business here
  const rounds = timeline.filter(({ kind }) => kind !== 'created')
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      <div className="mb-3 max-lg:hidden">
        <h2 className="mb-3 text-body-strong">{tProjects('history')}</h2>
        <StatusTimeline
          items={rounds.map(({ kind, date }, i) => ({
            key: `${rounds.length - i}-${kind}`,
            title: tProjects(`timeline.${kind}`),
            date,
            tone: TONE[kind],
          }))}
          data-testid="review-timeline"
        />
      </div>
      {history.map(({ decision, mark, comment, reviewer, date }, i) => {
        const words = (
          <div className="min-w-0">
            {/* While nothing new has been sent, the last one is the answer that holds */}
            <h2 className="text-body-strong">
              {i === 0 && status !== 'submitted' ? `${tProjects('feedbackTitle')} · ${date}` : t('previous', { date })}
            </h2>
            <p className="mt-0.5 text-small text-muted">
              <Words
                text={[
                  tProjects(`status.${decision}`),
                  mark !== null && tProjects('mark', { mark: String(mark) }),
                  reviewer,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            </p>
          </div>
        )
        const text = comment && <p className="text-body whitespace-pre-line wrap-anywhere">{comment}</p>
        const key = history.length - i
        // The last one is what the new version answers. The older ones say more on a tap, or the panel would be far away
        return i > 0 && text ? (
          <Disclosure key={key} summary={words} className="rounded-option bg-mist px-4 py-3" data-testid="review-past">
            {text}
          </Disclosure>
        ) : (
          <div key={key} className="flex flex-col gap-2 rounded-option bg-mist p-4" data-testid="review-past">
            {words}
            {text}
          </div>
        )
      })}
    </section>
  )
}
