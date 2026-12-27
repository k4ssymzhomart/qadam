// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  participantsTable,
  portfolioDocument,
  portfolioSheets,
  readStudent,
  shortlistTable,
  type Participant,
} from '@/features/export/model'
import { detailOf, FORMULA, SECRETS, wordsIn } from './people'

const now = new Date('2026-12-27T05:00:00Z')
const student = readStudent(detailOf())

describe('one student', () => {
  it('leaves behind every field that a file has no use for', () => {
    const everything = [
      student,
      portfolioDocument(student, wordsIn('ru'), { now, schoolYear: 2.5 }),
      portfolioSheets(student, wordsIn('ru'), 2.5),
      shortlistTable([{ student, note: null }], wordsIn('ru')),
    ].map((one) => JSON.stringify(one))
    for (const text of everything) for (const secret of SECRETS) expect(text).not.toContain(secret)
    // The class is the only number that is called `grade` anywhere, and it goes by another name here.
    expect(everything[0]).not.toContain('grade')
  })

  it('becomes finished words for the PDF', () => {
    const { labels, ...words } = portfolioDocument(student, wordsIn('ru'), { now, schoolYear: 2.5 })
    expect(words).toEqual({
      locale: 'ru',
      holder: { name: 'Сейткали Аружан Ерланқызы', gradeLine: '9 класс', school: 'Школа BINOM' },
      generatedOn: 'Сформировано 27 декабря 2026 г.',
      hours: {
        yearTotal: 'В этом учебном году: 2,5 ч',
        lifetimeTotal: 'Всего: 12,5 ч',
        rows: [
          // 23 December, 23:14 in UTC is the 24th in Almaty.
          { title: 'Сбор макулатуры', date: '24 декабря 2026 г.', hours: '2,5 ч' },
          { title: FORMULA, date: '10 мая 2026 г.', hours: '10 ч' },
        ],
      },
      works: [
        {
          title: 'Качество воды в реке Есиль',
          typeLabel: 'Ресерч',
          subject: 'Химия',
          reviewedOn: 'Проверено 20 декабря 2026 г.',
          defendedLabel: 'Защищено',
        },
        {
          title: 'Әлем картасы',
          typeLabel: 'Проект',
          subject: 'Свой предмет',
          reviewedOn: 'Проверено 1 декабря 2026 г.',
          defendedLabel: undefined,
        },
      ],
      certificates: [
        {
          code: 'QDM-EJ85-K3MH',
          kindLabel: 'Волонтёрские часы',
          title: 'Сбор макулатуры',
          date: '27 декабря 2026 г.',
          verifyUrl: 'http://localhost:3000/verify/QDM-EJ85-K3MH',
        },
        {
          code: 'QDM-QHZ0-ANWD',
          kindLabel: 'Защита проекта',
          title: 'Качество воды',
          date: '20 декабря 2026 г.',
          verifyUrl: 'http://localhost:3000/verify/QDM-QHZ0-ANWD',
        },
      ],
      watermark: undefined,
    })
    expect([labels.title, labels.page(2, 3), labels.verify('x')]).toEqual(['Портфолио', 'Стр. 2 из 3', 'Проверить: x'])
  })

  it('has no total of the school year for a committee, whose database function sends none', () => {
    const { hours, watermark } = portfolioDocument(student, wordsIn('ru'), { now, watermark: 'Выгружено: X' })
    expect([hours.yearTotal, watermark]).toEqual([null, 'Выгружено: X'])
  })

  it.each([
    ['kk', '9-сынып', 'BINOM мектебі', 'Барлығы: 12,5 сағ', '2026 ж. 24 желтоқсан'],
    // No English name: the Russian one
    ['en', 'Grade 9', 'Школа BINOM', 'Total: 12.5 h', '24 December 2026'],
  ] as const)('speaks the language of the reader: %s', (locale, gradeLine, school, total, date) => {
    const { holder, hours } = portfolioDocument(student, wordsIn(locale), { now })
    expect(holder).toEqual({ name: 'Сейткали Аружан Ерланқызы', gradeLine, school })
    expect([hours.lifetimeTotal, hours.rows[0]!.date]).toEqual([total, date])
  })

  it('manages with a student of whom little is known', () => {
    const bare = readStudent(
      detailOf({
        full_name: null,
        grade: null,
        school: null,
        hours_by_initiative: [{ title: null, ends_at: null, hours: 1 }],
        works: [],
        certificates: [],
      }),
    )
    const { holder, hours } = portfolioDocument(bare, wordsIn('ru'), { now })
    expect(holder).toEqual({ name: 'Аружан С.', gradeLine: '', school: '' })
    expect(hours.rows).toEqual([{ title: '—', date: '', hours: '1 ч' }])
    const [, works, certificates] = portfolioSheets(bare, wordsIn('ru'), 0)
    expect([works!.rows, certificates!.rows]).toEqual([[['Пока нет записей.']], [['Пока нет записей.']]])
  })

  it('has one sheet for each part, with names that a program accepts in every language', () => {
    for (const locale of ['ru', 'kk', 'en'] as const) {
      const names = portfolioSheets(student, wordsIn(locale), 2.5).map(({ name }) => name)
      expect(new Set(names).size).toBe(3)
      for (const name of names) expect(name).toMatch(/^[^[\]/\\:*?]{1,31}$/)
    }
    const [hours, works, certificates] = portfolioSheets(student, wordsIn('ru'), 2.5)
    expect(hours!.rows).toEqual([
      ['В этом учебном году: 2,5 ч'],
      ['Всего: 12,5 ч'],
      ['Сбор макулатуры', new Date('2026-12-23T23:14:21.472Z'), 2.5],
      [FORMULA, new Date('2026-05-10T08:00:00Z'), 10],
    ])
    expect(works!.columns.map(({ header }) => header)).toEqual(['Название', 'Тип', 'Предмет', 'Дата', 'Защищено'])
    expect(works!.rows[1]).toEqual(['Әлем картасы', 'Проект', 'Свой предмет', new Date('2026-12-01T10:00:00Z'), null])
    expect(certificates!.rows[0]!.slice(3)).toEqual(['QDM-EJ85-K3MH', 'http://localhost:3000/verify/QDM-EJ85-K3MH'])
  })
})

describe('a shortlist', () => {
  it('has one row for each student, with counts and my own note', () => {
    const { columns, rows } = shortlistTable([{ student, note: 'Грант' }], wordsIn('ru'))
    expect(columns.map(({ header }) => header)).toEqual([
      'ФИО',
      'Класс',
      'Школа',
      'Часы',
      'Проверенные работы',
      'Коды грамот',
      'Заметка',
    ])
    expect(rows).toEqual([
      ['Сейткали Аружан Ерланқызы', 9, 'Школа BINOM', 12.5, 2, 'QDM-EJ85-K3MH, QDM-QHZ0-ANWD', 'Грант'],
    ])
  })
})

describe('the people of an action', () => {
  const one = (over: Partial<Participant>): Participant => ({
    name: 'Иванов Иван',
    classYear: 8,
    status: 'attended',
    confirmed: true,
    attendedAt: '2026-12-14T05:05:00Z',
    method: 'qr',
    hours: 3,
    ...over,
  })

  it('stand by name, and whoever still waits for a place comes last, in the order of the queue', () => {
    const { columns, rows } = participantsTable(
      [
        one({ name: 'Яковлев Ян', status: 'waitlisted', confirmed: false, attendedAt: null, method: null }),
        one({ name: 'Әбенов Әли' }),
        one({ name: 'Ахметова Дана', status: 'registered', confirmed: false, attendedAt: null, method: null }),
        one({ name: 'Абаева Ая', status: 'waitlisted', confirmed: false, attendedAt: null, method: null }),
        one({ name: null, classYear: null, status: 'no_show', confirmed: false, attendedAt: null, method: null }),
        one({ name: 'Борисов Олег', confirmed: false, method: 'walk_in', hours: 1.5 }),
      ],
      wordsIn('kk'),
    )
    expect(columns).toHaveLength(5)
    expect(rows.map(([name]) => name)).toEqual([
      // In the Kazakh alphabet «Ә» comes after «А».
      'Ахметова Дана',
      'Әбенов Әли',
      'Борисов Олег',
      'Оқушы',
      'Яковлев Ян',
      'Абаева Ая',
    ])
  })

  it('say how they came, and have hours only when they did', () => {
    const { rows } = participantsTable(
      [
        one({ name: 'А' }),
        one({ name: 'Б', confirmed: false, method: 'walk_in', hours: 1.5 }),
        one({ name: 'В', method: 'manual' }),
        one({ name: 'Г', method: null }),
        one({ name: 'Д', status: 'registered', confirmed: false, attendedAt: null, method: null }),
        // Marked by mistake and taken back: the time of the mark is no attendance.
        one({ name: 'Е', status: 'no_show', confirmed: false }),
      ],
      wordsIn('ru'),
    )
    expect(rows).toEqual([
      ['А', 8, 'Участие подтверждено', '14 дек. 2026 г., 10:05, по QR', 3],
      ['Б', 8, 'Ждёт подтверждения', '14 дек. 2026 г., 10:05, без записи', 1.5],
      ['В', 8, 'Участие подтверждено', '14 дек. 2026 г., 10:05, вручную', 3],
      ['Г', 8, 'Участие подтверждено', '14 дек. 2026 г., 10:05', 3],
      ['Д', 8, 'В списке', null, null],
      ['Е', 8, 'Не отмечено', null, null],
    ])
  })
})
