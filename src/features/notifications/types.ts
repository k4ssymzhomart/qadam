import type { ArtName } from '@/config/art'

/** One row of /notifications, rendered on the server through `kinds.ts`. */
export type NotificationRow = {
  id: string
  kind: string
  art: ArtName
  title: string
  body: string | null
  timeLabel: string
  unread: boolean
  href: string | null
}
export type NotificationGroup = { key: 'today' | 'yesterday' | 'earlier'; rows: NotificationRow[] }
