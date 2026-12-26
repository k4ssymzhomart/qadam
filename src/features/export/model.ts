// What stands in the files that leave the app (P5 §5.7) [F5.4]: one student, a shortlist, the people of an action. Every
// student passes through a shape that names its fields, so an id, a contact or a mark that comes along stays behind.
import 'server-only'
import type { useTranslations } from 'next-intl'
import { z } from 'zod'
import { schoolName } from '@/features/works/queries'
import { workSubject } from '@/features/works/schemas'
import type { Locale } from '@/i18n/locales'
import { capitalizeFirst, formatDateWithYear, formatNumber, formatShortDateWithYear, formatTime } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { getSiteUrl } from '@/lib/site-url'
import { Constants, type Database } from '@/lib/supabase/types'
import type { XlsxCell, XlsxSheet } from '@/lib/xlsx'
import type { PortfolioDocument } from './types'

/** The language of the file. `t` reads every namespace: `getTranslations({ locale })`. */
export type Words = { locale: Locale; t: ReturnType<typeof useTranslations<never>> }

const hoursIn = (hours: number, locale: Locale) => formatNumber(hours, locale, { maximumFractionDigits: 1 })
/** An action whose title I can no longer read (docs/01 §7.8) */
const UNTITLED = '—'

// One student --------------------------------------------------------------------------------------------------

const { certificate_kind, work_type } = Constants.public.Enums
const studentShape = z
  .object({
    display_name: z.string(),
    full_name: z.string().nullable(),
    grade: z.number().nullable(),
    school: z.object({ ru: z.string(), kk: z.string().nullable(), en: z.string().nullable() }).nullable(),
    hours_total: z.number(),
    hours_by_initiative: z.array(
      z.object({ title: z.string().nullable(), ends_at: z.string().nullable(), hours: z.number() }),
    ),
    works: z.array(
      z.object({
        type: z.enum(work_type),
        title: z.string(),
        subject: z.string().nullable(),
        reviewed_at: z.string().nullable(),
        defended_at: z.string().nullable(),
      }),
    ),
    certificates: z.array(
      z.object({ code: z.string(), kind: z.enum(certificate_kind), title: z.string(), issued_at: z.string() }),
    ),
  })
  .transform(({ display_name, full_name, grade: classYear, ...rest }) => ({
    ...rest,
    name: full_name || display_name,
    classYear,
  }))
export type ExportedStudent = z.output<typeof studentShape>

/** From the answer of `committee_student_detail`, or from my own rows in the same shape */
export const readStudent = (json: unknown): ExportedStudent => studentShape.parse(json)

const schoolOf = ({ school }: ExportedStudent, locale: Locale) => (school ? schoolName(school, locale) : '')
const verifyUrl = (code: string) => `${getSiteUrl()}/verify/${code}`
/** A subject of our list in the reader's language, an older free text as it was written */
function subjectOf(subject: string | null, t: Words['t']) {
  const key = workSubject(subject)
  return key ? t(`common.subjects.${key}`) : capitalizeFirst(subject?.trim() ?? '')
}

/** `schoolYear`: hours since 1 September, only in my own file. `watermark`: who has downloaded it, never in my own. */
type Extra = { now: Date; schoolYear?: number; watermark?: string }

export function portfolioDocument(student: ExportedStudent, { locale, t }: Words, extra: Extra): PortfolioDocument {
  const day = (value: Date | string) => formatDateWithYear(value, locale)
  const { classYear, hours_total, hours_by_initiative, works, certificates } = student
  return {
    locale,
    holder: {
      name: student.name,
      gradeLine: classYear === null ? '' : formatGrade(classYear, locale),
      school: schoolOf(student, locale),
    },
    generatedOn: t('export.pdf.generated', { date: day(extra.now) }),
    hours: {
      yearTotal:
        extra.schoolYear === undefined ? null : t('export.pdf.hoursYear', { hours: hoursIn(extra.schoolYear, locale) }),
      lifetimeTotal: t('export.pdf.hoursTotal', { hours: hoursIn(hours_total, locale) }),
      rows: hours_by_initiative.map(({ title, ends_at, hours }) => ({
        title: title ?? UNTITLED,
        date: ends_at ? day(ends_at) : '',
        hours: t('certificates.hoursValue', { hours: hoursIn(hours, locale) }),
      })),
    },
    works: works.map((work) => ({
      title: work.title,
      typeLabel: t(`projects.type.${work.type}`),
      subject: subjectOf(work.subject, t),
      reviewedOn: work.reviewed_at ? t('export.pdf.reviewedOn', { date: day(work.reviewed_at) }) : '',
      defendedLabel: work.defended_at ? t('export.pdf.defended') : undefined,
    })),
    certificates: certificates.map(({ code, kind, title, issued_at }) => ({
      code,
      kindLabel: t(`certificates.kind.${kind}`),
      title,
      date: day(issued_at),
      verifyUrl: verifyUrl(code),
    })),
    labels: {
      title: t('export.pdf.title'),
      hours: t('export.pdf.hours'),
      works: t('export.pdf.works'),
      certificates: t('export.pdf.certificates'),
      verify: (url) => t('export.pdf.verifyAt', { url }),
      page: (n, total) => t('export.pdf.page', { n, total }),
      empty: t('export.pdf.empty'),
    },
    watermark: extra.watermark,
  }
}

/** The same for a spreadsheet, one sheet per section */
export function portfolioSheets(student: ExportedStudent, { locale, t }: Words, schoolYear: number): XlsxSheet[] {
  const day = (iso: string | null) => iso && new Date(iso)
  const orEmpty = (rows: XlsxCell[][]) => (rows.length > 0 ? rows : [[t('export.pdf.empty')]])
  return [
    {
      name: t('export.pdf.hours'),
      columns: [
        { header: t('export.columns.title'), width: 60 },
        { header: t('export.columns.date'), width: 14 },
        { header: t('export.columns.hours'), width: 10 },
      ],
      rows: [
        // Sentences, so that the column of numbers adds up to the total and not to three times as much
        [t('export.pdf.hoursYear', { hours: hoursIn(schoolYear, locale) })],
        [t('export.pdf.hoursTotal', { hours: hoursIn(student.hours_total, locale) })],
        ...student.hours_by_initiative.map((row) => [row.title ?? UNTITLED, day(row.ends_at), row.hours]),
      ],
    },
    {
      name: t('export.pdf.works'),
      columns: [
        { header: t('export.columns.title'), width: 60 },
        { header: t('export.columns.type'), width: 16 },
        { header: t('export.columns.subject'), width: 24 },
        { header: t('export.columns.date'), width: 14 },
        { header: t('export.pdf.defended'), width: 14 },
      ],
      rows: orEmpty(
        student.works.map((work) => [
          work.title,
          t(`projects.type.${work.type}`),
          subjectOf(work.subject, t),
          day(work.reviewed_at),
          day(work.defended_at),
        ]),
      ),
    },
    {
      name: t('export.pdf.certificates'),
      columns: [
        { header: t('export.columns.title'), width: 60 },
        { header: t('export.columns.kind'), width: 24 },
        { header: t('export.columns.date'), width: 14 },
        { header: t('export.columns.code'), width: 16 },
        { header: t('export.columns.verify'), width: 56 },
      ],
      rows: orEmpty(
        student.certificates.map(({ code, kind, title, issued_at }) => [
          title,
          t(`certificates.kind.${kind}`),
          day(issued_at),
          code,
          verifyUrl(code),
        ]),
      ),
    },
  ]
}

// Lists --------------------------------------------------------------------------------------------------------

/** One table for both formats of a list: XLSX and CSV hold the same cells. */
export type ExportTable = { columns: XlsxSheet['columns']; rows: (string | number | null)[][] }

export function shortlistTable(
  rows: { student: ExportedStudent; note: string | null }[],
  { locale, t }: Words,
): ExportTable {
  return {
    columns: [
      { header: t('export.columns.fullName'), width: 32 },
      { header: t('export.columns.grade'), width: 8 },
      { header: t('export.columns.school'), width: 32 },
      { header: t('export.columns.hours'), width: 10 },
      { header: t('export.columns.reviewedWorks'), width: 14 },
      { header: t('export.columns.certificateCodes'), width: 32 },
      { header: t('export.columns.note'), width: 48 },
    ],
    rows: rows.map(({ student, note }) => [
      student.name,
      student.classYear,
      schoolOf(student, locale),
      student.hours_total,
      student.works.length,
      student.certificates.map(({ code }) => code).join(', '),
      note,
    ]),
  }
}

export type Participant = {
  /** null: the school no longer knows this person, so nobody may read the name */
  name: string | null
  classYear: number | null
  status: Database['public']['Enums']['signup_status']
  confirmed: boolean
  attendedAt: string | null
  /** `attendance_method`: `manual`, `qr` or `walk_in` */
  method: string | null
  /** Their own hours, else those of the action */
  hours: number
}

const METHOD = {
  manual: 'export.method.manual',
  qr: 'export.method.qr',
  walk_in: 'export.method.walk_in',
} as const
const isMethod = (method: string | null): method is keyof typeof METHOD =>
  method !== null && Object.hasOwn(METHOD, method)

/** By name, as on the attendance board; whoever still waits for a place comes last. */
export function participantsTable(people: Participant[], { locale, t }: Words): ExportTable {
  const { compare } = new Intl.Collator(locale)
  const waits = (one: Participant) => (one.status === 'waitlisted' ? 1 : 0)
  const mark = ({ attendedAt, method }: Participant) => {
    if (!attendedAt) return null
    const time = `${formatShortDateWithYear(attendedAt, locale)}, ${formatTime(attendedAt, locale)}`
    return isMethod(method) ? t('export.markedAt', { time, method: t(METHOD[method]) }) : time
  }
  return {
    columns: [
      { header: t('export.columns.fullName'), width: 32 },
      { header: t('export.columns.grade'), width: 8 },
      { header: t('export.columns.status'), width: 26 },
      { header: t('export.columns.attendance'), width: 36 },
      { header: t('export.columns.hours'), width: 10 },
    ],
    rows: people
      .map((one) => ({ ...one, name: one.name || t('common.role.student') }))
      .toSorted((a, b) => waits(a) - waits(b) || (waits(a) ? 0 : compare(a.name, b.name)))
      .map((one) => {
        const came = one.status === 'attended'
        return [
          one.name,
          one.classYear,
          t(`volunteer.status.${came && one.confirmed ? 'confirmed' : one.status}`),
          came ? mark(one) : null,
          came ? one.hours : null,
        ]
      }),
  }
}
