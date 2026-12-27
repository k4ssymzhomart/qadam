// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { toXlsx } from '@/lib/xlsx'
import { readXlsx, unzip } from './read-xlsx'

/** Days since 30 December 1899, the way a spreadsheet counts them */
const dayNumber = (iso: string) => Date.parse(iso) / 86_400_000 + 25_569

describe('toXlsx', () => {
  const columns = [
    { header: 'Название', width: 40 },
    { header: 'Дата', width: 12 },
    { header: 'Часы', width: 8 },
  ]

  it('writes the headings and every kind of cell as it is read back', async () => {
    const [sheet, ...more] = readXlsx(
      await toXlsx([
        {
          name: 'Волонтёрские часы',
          columns,
          rows: [
            ['Әлем · Қадам · Ұстаз · Үміт · Іскер', new Date('2026-12-14T05:00:00Z'), 2.5],
            ['«Кавычки» & <теги> "да"', null, 0],
            [null, null, null],
            ['Последняя'],
          ],
        },
      ]),
    )
    expect(more).toEqual([])
    expect(sheet!.name).toBe('Волонтёрские часы')
    expect(sheet!.rows[0]).toEqual(['Название', 'Дата', 'Часы'])
    expect(sheet!.rows[1]).toEqual(['Әлем · Қадам · Ұстаз · Үміт · Іскер', dayNumber('2026-12-14T00:00:00Z'), 2.5])
    expect(sheet!.rows[2]).toEqual(['«Кавычки» & <теги> "да"', null, 0])
    expect(sheet!.rows.at(-1)).toEqual(['Последняя'])
  })

  it('never makes a formula out of what somebody has typed', async () => {
    const hostile = ['=HYPERLINK("https://evil.test","Открыть")', '@SUM(A1)', '+7 701', '-1', '\t=1+1', "'=1"]
    const [sheet] = readXlsx(await toXlsx([{ name: 'Т', columns, rows: hostile.map((text) => [text]) }]))
    expect(sheet!.formulas).toBe(0)
    expect(sheet!.rows.slice(1).map(([text]) => text)).toEqual(hostile)
    // «@»: a text, and it stays one when somebody edits the cell.
    expect(sheet!.formats.get('A2')).toBe('@')
  })

  it('holds the day in Almaty and no time, also shortly after midnight there', async () => {
    const [sheet] = readXlsx(await toXlsx([{ name: 'Т', columns, rows: [['ночь', new Date('2026-12-13T19:30:00Z')]] }]))
    expect(sheet!.rows[1]![1]).toBe(dayNumber('2026-12-14T00:00:00Z'))
    expect(sheet!.formats.get('B2')).toBe('dd.mm.yyyy')
  })

  it('takes several sheets and cuts a name that no program would open', async () => {
    const sheets = readXlsx(
      await toXlsx([
        { name: 'Часы', columns, rows: [] },
        { name: 'Очень длинное название листа, длиннее 31 знака', columns, rows: [] },
      ]),
    )
    expect(sheets.map(({ name }) => name)).toEqual(['Часы', 'Очень длинное название листа, д'])
  })

  it('keeps the headings in sight', async () => {
    const files = unzip(await toXlsx([{ name: 'Т', columns, rows: [['a']] }]))
    expect(files.get('xl/worksheets/sheet1.xml')).toMatch(/<pane [^>]*ySplit="1"[^>]*state="frozen"/)
  })
})
