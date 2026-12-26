// The school's queue of complaints (P5) [N9]. Who complained is never part of it: the queue shows how many and why.
import type { ReportReason, ReportTarget } from './schemas'

export type ReportGroup = {
  target: ReportTarget
  /** null when the item is gone */
  title: string | null
  reasons: { reason: ReportReason; count: number }[]
  /** The newest text somebody wrote */
  latest: string | null
  date: string
  /** A work: out of the showcase, or out of the school's feed as well */
  hold: 'public' | 'school' | null
  /** The item's own screen, when staff have one */
  href: string | null
}
