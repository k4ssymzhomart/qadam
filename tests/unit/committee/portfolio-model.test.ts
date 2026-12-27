import { describe, expect, it } from 'vitest'
import { fromCommitteeDetail, type PortfolioFormat } from '@/features/committee/portfolio'
import type { Locale } from '@/i18n/locales'
import { formatDateWithYear } from '@/lib/dates'

const format = (locale: Locale = 'ru'): PortfolioFormat => ({
  locale,
  date: (iso) => formatDateWithYear(iso, locale),
  gradeLabel: (classYear) => `${classYear} класс`,
  subject: (key) => `предмет ${key}`,
  category: (key) => `направление ${key}`,
})
const id = (n: number) => `50000000-0000-4000-a000-${String(n).padStart(12, '0')}`

/** What `committee_student_detail` answers, and next to it what it must never answer: marks, comments, contacts */
const LEAKS = {
  grade: 5,
  last_grade: 4,
  mark: 3,
  comment: 'СЕКРЕТ',
  reviews: [{ grade: 5, comment: 'СЕКРЕТ' }],
  author_id: 'СЕКРЕТ',
  storage_path: 'СЕКРЕТ',
  snapshot: { grade: 5, full_name: 'СЕКРЕТ' },
}
const work = (n: number, type: string, change: object = {}) => ({
  id: id(n),
  type,
  title: `Работа ${n}`,
  summary: 'Коротко о ней',
  subject: 'biology',
  tags: ['вода'],
  reviewed_at: '2026-12-10T20:30:00.123456+00:00', // 01:30 on the 11th in Almaty
  defended_at: null,
  team_work: false,
  reviewer: 'Г. Серикова',
  ...LEAKS,
  ...change,
})
const detail = {
  id: id(100),
  display_name: 'Аружан С.',
  full_name: 'Сейткали Аружан',
  grade: 9,
  avatar_preset: 'compass',
  bio: 'Люблю воду',
  skills: ['python', 'дизайн'],
  interests: ['ecology', 'science'],
  school: { id: id(200), ru: 'Школа BINOM', kk: 'BINOM мектебі', en: 'BINOM School' },
  hours_total: 6.5,
  events_confirmed: 3,
  hours_by_initiative: [
    { title: 'Ярмарка', ends_at: '2026-12-05T10:00:00+00:00', hours: 2 },
    { title: null, ends_at: '2026-08-31T19:30:00+00:00', hours: 1.5 }, // 1 September in Almaty
    { title: 'Субботник', ends_at: null, hours: 3 },
  ],
  works: [work(1, 'research', { defended_at: '2026-12-18T07:00:00Z' }), work(2, 'project', { team_work: true })],
  certificates: [
    { code: 'QDM-AAAA-1111', kind: 'volunteer_hours', title: 'Ярмарка', issued_at: '2026-12-06T05:00:00Z', hours: 2 },
    {
      code: 'QDM-BBBB-2222',
      kind: 'project_defense',
      title: 'Работа 1',
      issued_at: '2026-12-18T07:00:00Z',
      hours: null,
      ...LEAKS,
    },
  ],
  email: 'СЕКРЕТ',
  phone: 'СЕКРЕТ',
  birth_year: 2011,
}

describe('fromCommitteeDetail', () => {
  it('makes the page of a student, and there is no place in it for a mark', () => {
    const portfolio = fromCommitteeDetail(detail, format())
    expect(portfolio).toEqual({
      id: id(100),
      fullName: 'Сейткали Аружан',
      avatar: 'compass',
      grade: '9 класс',
      school: 'Школа BINOM',
      bio: 'Люблю воду',
      skills: ['python', 'дизайн'],
      interests: ['направление ecology', 'направление science'],
      research: [
        {
          id: id(1),
          title: 'Работа 1',
          summary: 'Коротко о ней',
          subject: 'предмет biology',
          reviewer: 'Г. Серикова',
          reviewedOn: '11 декабря 2026 г.',
          defendedOn: '18 декабря 2026 г.',
          team: false,
          files: null,
          links: [],
        },
      ],
      projects: [
        {
          id: id(2),
          title: 'Работа 2',
          summary: 'Коротко о ней',
          subject: 'предмет biology',
          reviewer: 'Г. Серикова',
          reviewedOn: '11 декабря 2026 г.',
          defendedOn: null,
          team: true,
          files: null,
          links: [],
        },
      ],
      certificates: [
        {
          code: 'QDM-AAAA-1111',
          kind: 'volunteer_hours',
          title: 'Ярмарка',
          issuedOn: '6 декабря 2026 г.',
          hours: 2,
        },
        {
          code: 'QDM-BBBB-2222',
          kind: 'project_defense',
          title: 'Работа 1',
          issuedOn: '18 декабря 2026 г.',
          hours: null,
        },
      ],
      hours: {
        total: 6.5,
        actions: 3,
        since: 'сентября 2026 г.',
        rows: [
          { title: 'Ярмарка', date: '5 декабря 2026 г.', hours: 2 },
          { title: null, date: '1 сентября 2026 г.', hours: 1.5 },
          { title: 'Субботник', date: null, hours: 3 },
        ],
      },
    })
    expect(JSON.stringify(portfolio)).not.toMatch(/СЕКРЕТ|last_grade|mark|comment|snapshot|2011/)
  })

  it('counts «с {month}» from the oldest action, in the words of every language', () => {
    const since = (locale: Locale, rows: object[] = detail.hours_by_initiative) =>
      fromCommitteeDetail({ ...detail, hours_by_initiative: rows }, format(locale)).hours.since
    expect(since('ru')).toBe('сентября 2026 г.') // «с сентября», not «с сентябрь»
    expect(since('kk')).toBe('2026 ж. қыркүйек') // «… айынан бастап»
    expect(since('en')).toBe('September 2026')
    // Whatever the order, and only actions with a date
    const row = (ends_at: string | null) => ({ title: 'x', ends_at, hours: 1 })
    expect(since('ru', [row('2025-01-09T05:00:00Z'), row('2026-05-20T05:00:00Z'), row(null)])).toBe('января 2025 г.')
    expect(since('ru', [row(null)])).toBeNull()
    expect(since('ru', [])).toBeNull()
  })

  it('speaks Russian where the school has no other name', () => {
    const school = (names: object | null, locale: Locale) =>
      fromCommitteeDetail({ ...detail, school: names }, format(locale)).school
    expect(school(detail.school, 'kk')).toBe('BINOM мектебі')
    expect(school({ ru: 'Школа', kk: null, en: '' }, 'kk')).toBe('Школа')
    expect(school({ ru: 'Школа', kk: null, en: '' }, 'en')).toBe('Школа')
    expect(school(null, 'ru')).toBe('')
  })

  it('keeps a word of the student where there is no key for it', () => {
    const portfolio = fromCommitteeDetail(
      { ...detail, interests: ['ecology', 'шахматы'], works: [work(1, 'project', { subject: 'Робототехника' })] },
      format(),
    )
    expect(portfolio.interests).toEqual(['направление ecology', 'шахматы'])
    expect(portfolio.projects[0]!.subject).toBe('Робототехника')
  })

  it('is a page without rows for somebody who has only their hours', () => {
    const empty = fromCommitteeDetail(
      {
        ...detail,
        full_name: ' ',
        grade: null,
        avatar_preset: 'dragon',
        bio: ' ',
        skills: [],
        interests: [],
        works: [],
        certificates: [],
      },
      format(),
    )
    expect(empty).toMatchObject({
      fullName: 'Аружан С.',
      grade: null,
      avatar: null,
      bio: null,
      research: [],
      projects: [],
      certificates: [],
    })
  })

  it('leaves out what it cannot read, and never breaks', () => {
    const odd = fromCommitteeDetail(
      {
        ...detail,
        skills: ['python', 7, null, ' '],
        interests: 'ecology',
        works: [
          null,
          'x',
          work(1, 'poem'),
          work(2, 'project', { id: 5 }),
          work(3, 'project', { title: '' }),
          work(4, 'project', { reviewed_at: 'soon', team_work: 'yes', summary: 1, subject: null, reviewer: {} }),
        ],
        certificates: [
          { code: 'QDM-AAAA-1111', kind: 'diploma', title: 'x', issued_at: '2026-12-06T05:00:00Z' },
          { kind: 'award' },
        ],
        hours_total: '6.5',
        events_confirmed: Number.NaN,
        hours_by_initiative: { title: 'x' },
      },
      format(),
    )
    expect(odd.skills).toEqual(['python'])
    expect(odd.interests).toEqual([])
    expect(odd.projects).toEqual([
      {
        id: id(4),
        title: 'Работа 4',
        summary: null,
        subject: null,
        reviewer: null,
        reviewedOn: null,
        defendedOn: null,
        team: false,
        files: null,
        links: [],
      },
    ])
    expect(odd).toMatchObject({
      research: [],
      certificates: [],
      hours: { total: 0, actions: 0, since: null, rows: [] },
    })
    for (const nothing of [null, undefined, [], 'x', 5, {}])
      expect(fromCommitteeDetail(nothing, format())).toMatchObject({
        fullName: '',
        school: '',
        projects: [],
      })
  })
})
