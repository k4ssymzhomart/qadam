// The attendance board (P3 §6): one shape for curators in /teacher/initiatives/[id] and for grant holders in /scan.
import type { Database } from '@/lib/supabase/types'

type Enums = Database['public']['Enums']

/** A row of `mark_attendance`, as the browser client returns it. */
export type MarkRow = {
  result: string
  signup_id: string | null
  user_id: string | null
  display_name: string | null
  avatar_preset: string | null
  grade: number | null
  status: Enums['signup_status'] | null
}

export type AttendanceRowData = {
  signupId: string
  userId: string
  /** Legal name for staff, display name for coordinators */
  name: string
  /** «9 класс» */
  gradeLabel: string | null
  avatarPreset: string | null
  status: Enums['signup_status']
  /** «10:02», set when attended */
  markedAtLabel: string | null
  /** Hours set for this row, else the action's */
  hours: number
  hoursChanged: boolean
  confirmed: boolean
  /** The student's message, shown to curators only */
  dispute: string | null
}

export type AttendanceMode = 'curator' | 'coordinator'
/** When marking is allowed: `starts_at − 1 h … ends_at + 14 days` (Δ3 item 7); scanning ends 6 h after the end. */
export type MarkWindow = 'early' | 'open' | 'manualOnly' | 'closed'

export type AttendanceBoardData = {
  initiativeId: string
  title: string
  /** «19 декабря, 10:00–13:00» */
  dateLabel: string
  status: Enums['initiative_status']
  startsAt: string
  endsAt: string
  capacity: number | null
  registered: number
  hoursAwarded: number
  rows: AttendanceRowData[]
  queue: { signupId: string; name: string; gradeLabel: string | null; avatarPreset: string | null; position: number }[]
  window: MarkWindow
  /** The action has ended: the confirm bar may show */
  ended: boolean
  /** Nobody signs up any more */
  signupClosed: boolean
  signupClosesAt: string
  /** Some attended rows are not confirmed yet */
  unconfirmed: number
  certificatesIssued: number
  mode: AttendanceMode
  /** school_admin or admin within 7 days after the confirmation */
  canAdjust: boolean
}

export type FeedbackTone = 'success' | 'info' | 'warning' | 'error'
/** What to say after a scan or a tick. `key` is a full message key. */
export type AttendanceFeedback = {
  tone: FeedbackTone
  key: string
  values?: Record<string, string | number>
}
export type CoordinatorGrant = { id: string; userId: string; name: string; untilLabel: string | null }
export type ScanTarget = { id: string; title: string; timeLabel: string; location: string | null }
