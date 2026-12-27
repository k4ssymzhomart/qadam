// The portfolio of a student as a committee sees it (P5 §6.2.7), from the JSON of `committee_student_detail`; the student's
// own preview gives the same shape. Every field is taken by its name: a mark, a comment or a contact would find no place
// here even if the database sent one (R6, N6). Pure: the server brings the words and the dates.
import { isArtName } from '@/config/art'
import { isCategory, type Category } from '@/config/categories'
import { WORK_SUBJECTS, type WorkSubject } from '@/config/subjects'
import type { WorkFileItem, WorkLink, WorkVisibility } from '@/features/works/types'
import type { Locale } from '@/i18n/locales'
import { ACHIEVEMENTS } from './filters'
import type { Portfolio, PortfolioCertificate, PortfolioWork } from './types'

/** The language of whoever reads the portfolio */
export type PortfolioFormat = {
  locale: Locale
  /** «19 декабря 2026 г.» (`formatDateWithYear`) */
  date: (iso: string) => string
  /** «9 класс» (`formatGrade`) */
  gradeLabel: (classYear: number) => string
  /** `common.subjects.<key>` */
  subject: (key: WorkSubject) => string
  /** `categories.<key>` */
  category: (key: Category) => string
}

type Row = Record<string, unknown>
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value)
const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRow) : [])
const textOf = (value: unknown): string | null => (typeof value === 'string' && value.trim()) || null
const textsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(textOf).filter((text) => text !== null) : []
const numberOf = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)
/** A moment that a formatter can read */
const momentOf = (value: unknown): string | null =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null

/** The date without its day. Taken from a whole date, the Russian month has the case that «с» asks for: «с сентября». */
const monthOf = (date: string) => date.replace(/\b\d{1,2} /, '')

/** What somebody can open of a work */
export type Materials = Pick<PortfolioWork, 'files' | 'links'>

/** Everybody reads the links of a public work in the showcase. Of any other work a committee learns only that it has some. */
export const toMaterials = (
  { files, links }: { files: WorkFileItem[]; links: WorkLink[] },
  visibility: WorkVisibility,
): Materials => ({ files, links: visibility === 'public' || links.length === 0 ? links : 'school' })

/** Without the materials: whoever may open them reads them one work at a time. */
export function fromCommitteeDetail(json: unknown, format: PortfolioFormat): Portfolio {
  const detail = isRow(json) ? json : {}
  const dateOf = (value: unknown) => {
    const moment = momentOf(value)
    return moment && format.date(moment)
  }

  const worksOf = (type: 'research' | 'project') =>
    rowsOf(detail.works).flatMap((row): PortfolioWork[] => {
      const [id, title, subject] = [textOf(row.id), textOf(row.title), textOf(row.subject)]
      if (row.type !== type || !id || !title) return []
      const key = WORK_SUBJECTS.find((one) => one === subject)
      return [
        {
          id,
          title,
          summary: textOf(row.summary),
          subject: key ? format.subject(key) : subject,
          reviewer: textOf(row.reviewer),
          reviewedOn: dateOf(row.reviewed_at),
          defendedOn: dateOf(row.defended_at),
          team: row.team_work === true,
          files: null,
          links: [],
        },
      ]
    })

  const certificates = rowsOf(detail.certificates).flatMap((row): PortfolioCertificate[] => {
    const [code, title, issuedOn] = [textOf(row.code), textOf(row.title), dateOf(row.issued_at)]
    const kind = ACHIEVEMENTS.find((one) => one === row.kind)
    return code && title && issuedOn && kind ? [{ code, kind, title, issuedOn, hours: numberOf(row.hours) }] : []
  })

  const hours = rowsOf(detail.hours_by_initiative)
  const moments = hours.map((row) => momentOf(row.ends_at)).filter((moment) => moment !== null)
  const oldest = moments.toSorted((a, b) => Date.parse(a) - Date.parse(b))[0]

  const school = isRow(detail.school) ? detail.school : {}
  const classYear = numberOf(detail.grade)
  return {
    id: textOf(detail.id) ?? '',
    fullName: textOf(detail.full_name) ?? textOf(detail.display_name) ?? '',
    avatar: isArtName(detail.avatar_preset) ? detail.avatar_preset : null,
    grade: classYear === null ? null : format.gradeLabel(classYear),
    school: textOf(school[format.locale]) ?? textOf(school.ru) ?? '',
    bio: textOf(detail.bio),
    skills: textsOf(detail.skills),
    interests: textsOf(detail.interests).map((one) => (isCategory(one) ? format.category(one) : one)),
    research: worksOf('research'),
    projects: worksOf('project'),
    certificates,
    hours: {
      total: numberOf(detail.hours_total) ?? 0,
      actions: numberOf(detail.events_confirmed) ?? 0,
      since: oldest ? monthOf(format.date(oldest)) : null,
      rows: hours.map((row) => ({
        title: textOf(row.title),
        date: dateOf(row.ends_at),
        hours: numberOf(row.hours) ?? 0,
      })),
    },
  }
}
