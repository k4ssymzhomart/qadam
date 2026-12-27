// The school's queue of complaints (P5) [N9]. Who complained is never part of it: the queue shows how many and why.
import type { ReportReason, ReportTarget } from './schemas'

export type ReportGroup = {
  /** The app has no button to report a person; the database takes such a report all the same, and the school sees it. */
  target: ReportTarget | { type: 'profile'; id: string }
  /** null when the item is gone */
  title: string | null
  reasons: { reason: ReportReason; count: number }[]
  /** The newest text somebody wrote */
  latest: string | null
  /** Of the newest report */
  date: string
  /** The same exactly as the database gave it: `keepReportedItem` closes only what was on the screen */
  seen: string
  /** The oldest open report: since then the item waits. An ISO string */
  since: string
  /** A work: out of the showcase, out of the school's feed as well, or hidden by the school before this report came */
  hold: 'public' | 'school' | 'moderation' | null
  /** The item's own screen, when staff have one */
  href: string | null
}
