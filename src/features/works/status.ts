// What the author does next with a work, and the way it has gone so far (P4-S6). Pure: the page of the student and, from P5,
// the one of the teacher.
import type { WorkStatus, WorkTimelineKind } from './types'

export type WorkAction = 'submit' | 'revise' | 'share' | 'certificate' | 'none'

/** The ink action of /projects/[id]: none for others, and none while a teacher reads the work. */
export function primaryActionForWork(work: {
  status: WorkStatus
  defended: boolean
  /** The author or a teammate */
  mine: boolean
  /** false: the defence is recorded, but there is no certificate to open */
  hasCertificate?: boolean
}): WorkAction {
  if (!work.mine) return 'none'
  switch (work.status) {
    case 'draft':
      return 'submit'
    case 'submitted':
      return 'none'
    case 'needs_revision':
      return 'revise'
    case 'reviewed':
      return work.defended && work.hasCertificate !== false ? 'certificate' : 'share'
  }
}

type Review = { decision: WorkStatus; created_at: string; defended_at: string | null }
type TimelineEvent = { kind: WorkTimelineKind; at: string }

/** For events of the same moment: a defence is recorded together with the decision */
const ORDER: readonly WorkTimelineKind[] = ['created', 'submitted', 'needs_revision', 'reviewed', 'defended']

/** The newest first. The database keeps the last time a work was sent, so earlier rounds show only their decision. */
export function timelineFromWork(work: {
  createdAt: string
  submittedAt: string | null
  status: WorkStatus
  reviews: readonly Review[]
}): TimelineEvent[] {
  const time = (at: string) => Date.parse(at)
  const reviews = work.reviews.toSorted((a, b) => time(a.created_at) - time(b.created_at))
  const events = reviews.flatMap(({ decision, created_at, defended_at }, i): TimelineEvent[] => {
    // A defence recorded later is a second «reviewed» right after the first: nobody reviewed the work again.
    const again = decision === 'reviewed' && reviews[i - 1]?.decision === 'reviewed'
    return [
      ...(!again && (decision === 'reviewed' || decision === 'needs_revision')
        ? [{ kind: decision, at: created_at }]
        : []),
      ...(defended_at ? [{ kind: 'defended' as const, at: defended_at }] : []),
    ]
  })
  // A draft that has been sent before was taken back.
  if (work.submittedAt && work.status !== 'draft') events.push({ kind: 'submitted', at: work.submittedAt })
  if (events.every(({ at }) => time(work.createdAt) <= time(at))) events.push({ kind: 'created', at: work.createdAt })
  return events.sort((a, b) => time(b.at) - time(a.at) || ORDER.indexOf(b.kind) - ORDER.indexOf(a.kind))
}
