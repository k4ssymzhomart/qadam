// CSV for programs (docs/03 §16.2); people get XLSX first. The mark at the start makes Excel read it as UTF-8.

/**
 * What a program for spreadsheets would run as a formula: such a cell begins with an apostrophe instead (names are typed by
 * students). A cell begins at the start of a text and, in Excel with the regional settings of Kazakhstan, which does not
 * divide at our comma, also after a «;» or a new line in it.
 */
const FORMULA = /(^|[;\n])(?=[=+\-@\t\r])/g
/** LibreOffice divides at «;» and tabs too, unless there are quotes. */
const QUOTED = /[",;\t\r\n]/

const escaped = (cell: string | number | null): string => {
  if (cell === null) return ''
  if (typeof cell === 'number') return String(cell)
  const text = cell.replace(FORMULA, "$1'")
  return QUOTED.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** The first row is that of the headers. */
export const toCsv = (rows: (string | number | null)[][]): string =>
  '\uFEFF' + rows.map((row) => row.map(escaped).join(',')).join('\r\n')
