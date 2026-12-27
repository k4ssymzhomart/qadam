// What the teacher cabinet reads (P5). The server makes the words: dates, waiting times, grades. Legal names exist only in
// these shapes, because only verified staff of the school see them (N6).
import type { WorkFileItem, WorkLink, WorkStatus, WorkTimelineItem, WorkType } from '@/features/works/types'

// The inbox --------------------------------------------------------------------------------------------------------

export type InboxSectionKey = 'reviews' | 'confirm' | 'proposals' | 'today' | 'students' | 'teachers' | 'reports'
export type InboxRow = {
  id: string
  /** The title of a work or an action, the name of a person */
  title: string
  /** «Жанов Ербол · 10 класс · ждёт 2 дня» */
  meta: string
  /** null: the row has buttons of its own (students) */
  href: string | null
  /** From 2: «Раунд 2» */
  round: number | null
  /** «Сегодня», for actions with a limit: how many have signed up */
  places?: { taken: number; capacity: number }
}
export type InboxSection = {
  key: InboxSectionKey
  count: number
  /** «Дольше всех ждёт: 4 дня»; null for today's actions and when everything has come today */
  longest: string | null
  /** At most 3 */
  rows: InboxRow[]
  /** «Все»; null when the section opens a sheet or has nothing more */
  allHref: string | null
}
export type TeacherInbox = {
  /** Only those with something in them, in the order of the screen */
  sections: InboxSection[]
  /** The one ink action: the oldest work, else the oldest list, else a new action */
  primary: { kind: 'review' | 'confirm' | 'create'; href: string }
  /** Every waiting student (≤ 50), for the sheet of a teacher who has no school hub */
  students: InboxRow[]
  stats: { participants: number; works: number; hours: number } | null
  /** Has never organised an action */
  firstRun: boolean
}

// The queue --------------------------------------------------------------------------------------------------------

export type ReviewSegment = 'waiting' | 'mine' | 'done'
/** `round` 3 means «3+» */
export type ReviewQueueState = {
  seg: ReviewSegment
  type: WorkType | null
  subject: string | null
  grade: number | null
  round: 1 | 2 | 3 | null
}
export type ReviewDecision = 'reviewed' | 'needs_revision'
export type ReviewRow = {
  /** Of the row: under «Готово» two decisions on one work are two rows */
  key: string
  /** Of the work */
  id: string
  title: string
  type: WorkType
  /** The stored key for the filter, the words for people */
  subject: string | null
  subjectLabel: string | null
  /** Legal name and grade, or the name of the team and how many they are: «Smart Astana · 3 ученика» (G4) */
  who: string
  authorGrade: number | null
  round: number
  status: WorkStatus
  /** «Готово»: what was decided */
  decision: ReviewDecision | null
  /** «ждёт 2 дня» or the date of the decision */
  when: string
}
export type ReviewQueue = {
  /** Of the chosen segment, narrowed by the filters */
  rows: ReviewRow[]
  /** Without the filters; under «Готово» decisions, not works */
  counts: Record<ReviewSegment, number>
  /** What the segment can be narrowed to, whatever is chosen now */
  subjects: { value: string; label: string }[]
  grades: number[]
}

// One work ---------------------------------------------------------------------------------------------------------

export type ReviewRound = {
  decision: ReviewDecision
  mark: number | null
  comment: string | null
  reviewer: string | null
  date: string
}
export type ReviewWork = {
  id: string
  type: WorkType
  title: string
  description: string
  subject: string | null
  tags: string[]
  links: WorkLink[]
  files: WorkFileItem[]
  status: WorkStatus
  round: number
  author: { name: string; grade: string | null }
  team: { name: string; members: { name: string; grade: string | null }[] } | null
  submittedOn: string | null
  /** `submitted_at` exactly as the database gave it: `reviewWork` accepts only the version that was read (G3) */
  version: string | null
  /** Whom the student asked, when that is somebody else and the work still waits */
  askedReviewer: string | null
  /** Newest first. A defence recorded later is no round: see `defendedOn` */
  history: ReviewRound[]
  timeline: WorkTimelineItem[]
  lastMark: number | null
  defendedOn: string | null
  /** Taken out of sight by reports or by the school */
  hidden: 'reports' | 'moderation' | null
  /** The next oldest work that waits */
  nextId: string | null
}
/** What `reviewWork` answers. `nextWorkId`: «Следующая работа», null when none is left */
export type ReviewSaved = { status: ReviewDecision; certificates: number; nextWorkId: string | null }
