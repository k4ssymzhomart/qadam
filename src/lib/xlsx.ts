// Spreadsheets for people (docs/03 §16.3): one bold row of headings that stays in sight, and cells of the right kind. A text
// is written as text, whatever it begins with, so nobody's title is ever counted as a formula.
import 'server-only'
import writeExcelFile, { type CellObject } from 'write-excel-file/node'
import { almatyToday } from '@/lib/almaty'

export type XlsxCell = string | number | Date | null
export type XlsxSheet = {
  /** Cut at 31 characters, the most a program for spreadsheets takes; two sheets may not have the same name */
  name: string
  /** `width` in characters */
  columns: { header: string; width: number }[]
  rows: XlsxCell[][]
}

/** The day in Almaty at 00:00 UTC: a cell counts whole days, and the format reads them in UTC. */
const almatyDay = (date: Date) => new Date(almatyToday(date))

const TOP = { alignVertical: 'top' } as const
function cell(value: XlsxCell): CellObject | null {
  if (value === null || value === '') return null
  if (value instanceof Date) return { ...TOP, value: almatyDay(value), type: Date, format: 'dd.mm.yyyy' }
  if (typeof value === 'number') return { ...TOP, value, type: Number }
  // «@» keeps it a text also when somebody edits the cell.
  return { ...TOP, value, type: String, format: '@', wrap: true }
}

export function toXlsx(sheets: XlsxSheet[]): Promise<Buffer> {
  return writeExcelFile(
    sheets.map(({ name, columns, rows }) => ({
      sheet: name.slice(0, 31),
      columns: columns.map(({ width }) => ({ width })),
      stickyRowsCount: 1,
      orientation: 'landscape' as const,
      data: [
        columns.map(({ header }) => ({ ...TOP, value: header, type: String, fontWeight: 'bold' as const, wrap: true })),
        ...rows.map((row) => row.map(cell)),
      ],
    })),
  ).toBuffer()
}
