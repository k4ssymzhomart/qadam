// What an organiser reads after a scan, a tick or a refusal, and when marking is allowed (P3 §5.8, Δ3 item 7).
import { toMs, type Instant } from '@/lib/almaty'
import { DB_ERROR_KEYS } from '@/lib/error-keys'
import type { AttendanceFeedback, MarkRow, MarkWindow } from './types'

const HOUR = 3_600_000

/** The conditions of `mark_attendance`: from 1 h before the start; scans until 6 h, ticks until 14 days after the end. */
export function markWindow({ startsAt, endsAt, now }: { startsAt: Instant; endsAt: Instant; now: Date }): MarkWindow {
  const t = now.getTime()
  if (t < toMs(startsAt) - HOUR) return 'early'
  if (t <= toMs(endsAt) + 6 * HOUR) return 'open'
  return t <= toMs(endsAt) + 14 * 24 * HOUR ? 'manualOnly' : 'closed'
}

/** Rules that the organiser cannot change by trying again; everything else is an error. */
const RULES = new Set([
  'cannot_mark_self',
  'too_early',
  'qr_window_closed',
  'attendance_window_closed',
  'initiative_not_active',
])
const WRONG_CODE: AttendanceFeedback = { tone: 'error', key: 'attendance.codeWrong' }
const GENERIC: AttendanceFeedback = { tone: 'error', key: 'errors.generic' }

/** Takes a database key (`too_early`) or a message key (`errors.too_early`), and never repeats any other text. */
function refusal(error: string): AttendanceFeedback {
  const name = error.replace(/^errors\./, '')
  if (!DB_ERROR_KEYS.has(name) && name !== 'offline') return GENERIC
  return { tone: RULES.has(name) ? 'warning' : 'error', key: `errors.${name}` }
}

export function attendanceFeedback(
  row: MarkRow | { error: string } | { local: 'wrong_code' },
  /** `time`: when the mark was made, «10:02». `name`: as this organiser knows the student, else the display name. */
  extra: { time?: string; name?: string } = {},
): AttendanceFeedback {
  if ('local' in row) return WRONG_CODE
  if ('error' in row) return refusal(row.error)

  const name = extra.name ?? row.display_name
  // The same two results answer a mark that was taken back.
  const undone = row.status === 'no_show'
  switch (row.result) {
    case 'marked':
      if (undone) return { tone: 'info', key: 'attendance.unmarked' }
      return name
        ? { tone: 'success', key: 'attendance.markedToast', values: { name } }
        : { tone: 'success', key: 'attendance.present' }
    case 'already_marked':
      if (undone) return { tone: 'info', key: 'attendance.unmarked' }
      if (extra.time) return { tone: 'info', key: 'attendance.already', values: { time: extra.time } }
      return name
        ? { tone: 'info', key: 'attendance.alreadyMarked', values: { name } }
        : { tone: 'info', key: 'attendance.present' }
    case 'already_confirmed':
      return { tone: 'info', key: 'attendance.alreadyConfirmed' }
    case 'not_registered':
      return { tone: 'warning', key: 'attendance.notOnList' }
    case 'invalid_token':
      return WRONG_CODE
    default:
      return GENERIC
  }
}
