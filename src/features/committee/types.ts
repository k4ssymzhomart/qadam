// What an admissions committee sees (P5): only students who agreed, only what the school has confirmed. No mark, comment,
// draft or contact has a place in these shapes (R6, N6, N9).
import type { ArtName } from '@/config/art'
import type { Category } from '@/config/categories'
import type { CertificateKind } from '@/features/certificates/types'
import type { WorkFileItem, WorkLink } from '@/features/works/types'

export const HOURS_STEPS = [10, 25, 50] as const
export const COMMITTEE_GRADES = [9, 10, 11] as const
/** «Заметка» on the shortlist */
export const NOTE_MAX = 200
/** The filters as the address holds them */
export type CommitteeQuery = {
  q: string
  directions: Category[]
  skills: string[]
  topics: string[]
  achievements: CertificateKind[]
  hours: (typeof HOURS_STEPS)[number] | null
  gradeMin: (typeof COMMITTEE_GRADES)[number] | null
  gradeMax: (typeof COMMITTEE_GRADES)[number] | null
  school: string | null
  page: number
}

/** docs/02 §5.7.5. The display name, never the legal one. */
export type StudentCardItem = {
  id: string
  name: string
  avatar: ArtName | null
  /** «9 класс · Школа BINOM» */
  line: string
  /** Skills, then interests, all of them: the card shows three and «+N» */
  tags: string[]
  /** All four in the search; the shortlist knows only the hours */
  counts: { projects?: number; research?: number; hours: number; certificates?: number }
  saved: boolean
  /** My own note, only in the shortlist */
  note: string | null
}

export type StudentsPage = {
  items: StudentCardItem[]
  /** Rows before these: the table reads «{offset + 1}–{offset + items.length}» */
  offset: number
  /** Where «Показать ещё» goes on; null after the last student. How many match in all nobody knows: «20+ учеников». */
  next: number | null
}

export type PortfolioWork = {
  id: string
  title: string
  summary: string | null
  subject: string | null
  reviewer: string | null
  reviewedOn: string | null
  defendedOn: string | null
  team: boolean
  /** null when this viewer may not open them */
  files: WorkFileItem[] | null
  /** Videos and repositories. Those of a public work are open to everybody; `'school'`: it has some for the school alone. */
  links: WorkLink[] | 'school'
}
export type PortfolioCertificate = {
  code: string
  kind: CertificateKind
  title: string
  issuedOn: string
  hours: number | null
}
/** One model for the committee's page and the student's own preview */
export type Portfolio = {
  id: string
  /** The only surface of a committee with the legal name, and it is audited */
  fullName: string
  avatar: ArtName | null
  grade: string | null
  school: string
  bio: string | null
  skills: string[]
  interests: string[]
  research: PortfolioWork[]
  projects: PortfolioWork[]
  certificates: PortfolioCertificate[]
  hours: {
    total: number
    actions: number
    /** «сентября 2026», from the oldest confirmed action */
    since: string | null
    rows: { title: string | null; date: string | null; hours: number }[]
  }
}

/** «Demo University · 12 дек.» */
export type ProfileView = { id: string; who: string; date: string }
