import { useTranslations } from 'next-intl'
import { Notice } from '@/components/ui/notice'
import type { WorkFeedback } from '../types'

/** «Отзыв учителя»: who, the mark, when, and the words. Only for the author and the team (P4-S6). */
export function FeedbackCard({ feedback }: { feedback: WorkFeedback }) {
  const t = useTranslations('projects')
  const { reviewer, grade, date, comment } = feedback
  return (
    <Notice tone="info" title={t('feedbackTitle')} data-testid="work-feedback">
      <p className="text-small text-violet-press">
        {[reviewer, grade !== null && t('mark', { mark: String(grade) }), date].filter(Boolean).join(' · ')}
      </p>
      {comment && <p className="mt-1.5 text-body whitespace-pre-line wrap-anywhere">{comment}</p>}
    </Notice>
  )
}
