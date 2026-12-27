import { describe, expect, it } from 'vitest'
import { toCsv } from '@/lib/csv'

const BOM = '\uFEFF'
/** One cell as the file holds it */
const cell = (value: string | number | null) => toCsv([[value]]).slice(BOM.length)

describe('toCsv', () => {
  it('starts with the mark by which Excel knows UTF-8, once, and ends every row but the last with CRLF', () => {
    expect(
      toCsv([
        ['ФИО', 'Класс', 'Часы'],
        ['Сейткали Аружан', 9, 2.5],
        ['Әлімжан Үміт', null, 0],
      ]),
    ).toBe(`${BOM}ФИО,Класс,Часы\r\nСейткали Аружан,9,2.5\r\nӘлімжан Үміт,,0`)
    expect(toCsv([])).toBe(BOM)
  })

  it('quotes what would end a cell, and doubles the quotes in it', () => {
    expect(cell('Вода, воздух')).toBe('"Вода, воздух"')
    expect(cell('Проект «Есиль», "часть 2"')).toBe('"Проект «Есиль», ""часть 2"""')
    expect(cell('первая\nвторая')).toBe('"первая\nвторая"')
    expect(cell('первая\r\nвторая')).toBe('"первая\r\nвторая"')
    expect(cell('5" экран')).toBe('"5"" экран"')
    // LibreOffice also splits at these two when it opens a file
    expect(cell('школа; класс')).toBe('"школа; класс"')
    expect(cell('школа\tкласс')).toBe('"школа\tкласс"')
    expect(cell('Просто текст — «так»')).toBe('Просто текст — «так»')
  })

  it.each([
    ['=1+1', "'=1+1"],
    ['+7 701 000 00 00', "'+7 701 000 00 00"],
    ['-2+3', "'-2+3"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\t=1', `"'\t=1"`],
    ['\r=1', `"'\r=1"`],
    ["=cmd|'/C calc'!A0", "'=cmd|'/C calc'!A0"],
    ['=HYPERLINK("http://x.test","Открыть")', `"'=HYPERLINK(""http://x.test"",""Открыть"")"`],
  ])('takes the power from a formula: %j', (typed, written) => {
    expect(cell(typed)).toBe(written)
  })

  it('does so too where Excel begins a cell when its lists are divided by «;», as in Kazakhstan', () => {
    expect(cell('Иванов;=1+1;x')).toBe(`"Иванов;'=1+1;x"`)
    expect(cell('Грант\n@SUM(A1)')).toBe(`"Грант\n'@SUM(A1)"`)
  })

  it('leaves these signs alone inside a text, and a number a number', () => {
    expect(cell('a=b, 9-A')).toBe('"a=b, 9-A"')
    expect(cell('Темирхан-Султан')).toBe('Темирхан-Султан')
    expect(cell('mail@example')).toBe('mail@example')
    expect(cell('— прочерк')).toBe('— прочерк')
    expect(cell(-1.5)).toBe('-1.5')
  })

  it('writes nothing for an empty cell', () => {
    expect(toCsv([[null, '', 'x']])).toBe(`${BOM},,x`)
  })
})
