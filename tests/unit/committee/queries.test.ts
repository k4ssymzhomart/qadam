import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CommitteeQuery } from '@/features/committee/types'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { mockDb, refused, type Answer } from '../teams/mock-db'

// What committees read (P5 §5.4, §6.2.6 to §6.2.8, §6.2.11): which question goes to the database and how often, and that the
// answers carry what the screens show and nothing else. Who may see whom is the database's matter (pgTAP 095, 096).
const db = mockDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: 'categories' }) =>
    createTranslator({ locale, namespace, messages: { ru, kk, en }[locale] as typeof ru }),
}))
const { countStudents, getProfileViews, getShortlist, getStudentPortfolio, readStudents, searchStudents } =
  await import('@/features/committee/queries')

const id = (n: number) => `10000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const reader = { id: id(900), role: 'committee', isCommittee: true } as Viewer
const BINOM = { ru: 'Школа BINOM', kk: 'BINOM мектебі', en: 'BINOM School' }
const everybody: CommitteeQuery = {
  q: '',
  directions: [],
  skills: [],
  topics: [],
  achievements: [],
  hours: null,
  gradeMin: null,
  gradeMax: null,
  school: null,
  page: 1,
}
const query = (change: Partial<CommitteeQuery> = {}): CommitteeQuery => ({ ...everybody, ...change })

/** A row of `committee_search` */
const found = (n: number, change: object = {}) => ({
  student_id: id(n),
  display_name: `Ученик ${n}.`,
  grade: 9,
  school_id: id(800),
  school: { id: id(800), ...BINOM },
  avatar_preset: 'book',
  skills: ['python'],
  interests: ['ecology'],
  research_count: 1,
  project_count: 2,
  certificates_count: 3,
  hours_total: 4.5,
  rank: 0.6,
  ...change,
})
const many = (n: number) => Array.from({ length: n }, (_, i) => found(i))

type Functions = Record<string, Answer | ((args: never) => Answer)>
const functions = (answers: Functions) =>
  db.rpc.mockImplementation((name, args) => {
    const answer = answers[name]
    return typeof answer === 'function' ? answer(args as never) : answer
  })
/** `committee_search`: a part of its rows, as asked for */
const searchable = (rows: object[]) =>
  functions({
    committee_search: ({ p_limit, p_offset }: { p_limit: number; p_offset: number }) => ({
      data: rows.slice(p_offset, p_offset + p_limit),
    }),
  })
const tables = (answers: Record<string, Answer>) => db.answer.mockImplementation(({ table }) => answers[table])
const called = () => db.rpc.mock.calls.map(([name]) => name)
const argsOf = (n = 0) => db.rpc.mock.calls[n]![1] as { p_topics?: string[]; p_limit: number; p_offset: number }

beforeEach(() => {
  vi.resetAllMocks()
  db.queries.length = 0
  tables({ shortlists: { data: [] } })
})

describe('the search', () => {
  it('reads one row more than a page, because the database gives no total', async () => {
    searchable(many(21))
    const page = await searchStudents(query(), 'ru')
    expect(page.items.map((student) => student.id)).toEqual(many(20).map((row) => row.student_id))
    expect(page).toMatchObject({ offset: 0, next: 20 })
    expect(argsOf()).toMatchObject({ p_limit: 21, p_offset: 0 })
  })

  it('ends where the database ends, also after a full last page', async () => {
    searchable(many(40))
    expect(await searchStudents(query({ page: 2 }), 'ru')).toMatchObject({ offset: 20, next: null })
    expect(argsOf()).toMatchObject({ p_limit: 21, p_offset: 20 })
    // An address that somebody has kept
    expect(await searchStudents(query({ page: 9 }), 'ru')).toEqual({ items: [], offset: 160, next: null })
  })

  it('«Показать ещё» reads the page before once more, for those who have moved up into it', async () => {
    searchable(many(45))
    const next = await readStudents(query(), 20, 'ru', 20)
    expect(argsOf()).toMatchObject({ p_limit: 41, p_offset: 0 })
    expect(next.items.map((student) => student.id)).toEqual(many(40).map((row) => row.student_id))
    expect(next).toMatchObject({ offset: 20, next: 40 })
    // At the end there is nothing more, however much is read twice
    const end = await readStudents(query(), 40, 'ru', 20)
    expect([end.items.length, end.next]).toEqual([25, null])
  })

  it('says of a student what a card shows, and nothing more', async () => {
    searchable([found(1)])
    tables({ shortlists: { data: [{ student_id: id(1) }] } })
    expect((await searchStudents(query(), 'ru')).items).toEqual([
      {
        id: id(1),
        name: 'Ученик 1.',
        avatar: 'book',
        line: '9 класс · Школа BINOM',
        tags: ['python', 'Экология'],
        counts: { projects: 2, research: 1, hours: 4.5, certificates: 3 },
        saved: true,
        note: null,
      },
    ])
    expect(db.queries).toMatchObject([{ table: 'shortlists', columns: 'student_id', filters: { student_id: [id(1)] } }])
  })

  it('speaks the language of the reader, and Russian where the school has no other name', async () => {
    searchable([found(1), found(2, { school: { ...BINOM, kk: null } })])
    const [first, second] = (await searchStudents(query(), 'kk')).items
    expect(first).toMatchObject({ line: '9-сынып · BINOM мектебі', tags: ['python', kk.categories.ecology] })
    expect(second!.line).toBe('9-сынып · Школа BINOM')
  })

  it('names an interest once, keeps a word of the student, and does without a picture or a grade', async () => {
    searchable([found(1, { skills: ['экология', 'шахматы'], interests: ['ecology', 'астрономия'] })])
    expect((await searchStudents(query(), 'ru')).items[0]!.tags).toEqual(['экология', 'шахматы', 'астрономия'])
    searchable([found(1, { avatar_preset: 'gone', grade: null, skills: [], interests: [] })])
    expect((await searchStudents(query(), 'ru')).items[0]).toMatchObject({
      avatar: null,
      line: 'Школа BINOM',
      tags: [],
    })
  })

  it('looks for a direction by its key and by its word in every language, without soft hyphens', async () => {
    searchable([])
    await searchStudents(query({ directions: ['ecology'] }), 'en')
    expect(kk.categories.ecology).toContain('\u00AD')
    expect(new Set(argsOf().p_topics)).toEqual(
      new Set(['ecology', 'экология', kk.categories.ecology.replaceAll('\u00AD', '').toLowerCase()]),
    )
    expect(db.queries).toEqual([]) // nobody is found, so there is nobody to look for on my list
  })

  it('counts for the button of the filters up to 50', async () => {
    searchable(many(50))
    expect(await countStudents(query())).toEqual({ n: 50, more: true })
    searchable(many(3))
    expect(await countStudents(query())).toEqual({ n: 3, more: false })
    expect(argsOf()).toMatchObject({ p_limit: 50, p_offset: 0 })
    expect(db.queries).toEqual([])
  })

  it('leaves a refusal to the error screen, by its code alone', async () => {
    functions({ committee_search: refused('forbidden', '42501') })
    await expect(searchStudents(query({ q: 'Аружан' }), 'ru')).rejects.toThrow(/^committee\.search: 42501$/)
  })
})

describe('a portfolio', () => {
  const work = (n: number, type: 'research' | 'project', change: object = {}) => ({
    id: `50000000-0000-4000-a000-${String(n).padStart(12, '0')}`,
    type,
    title: `Работа ${n}`,
    summary: 'Коротко',
    subject: 'biology',
    tags: ['вода'],
    reviewed_at: '2026-12-10T05:00:00Z',
    defended_at: null,
    team_work: false,
    reviewer: 'Г. Серикова',
    ...change,
  })
  const detail = {
    id: id(1),
    display_name: 'Аружан С.',
    full_name: 'Сейткали Аружан',
    grade: 9,
    avatar_preset: 'book',
    bio: 'Люблю воду',
    skills: ['python'],
    interests: ['ecology'],
    school: BINOM,
    hours_total: 2,
    events_confirmed: 1,
    hours_by_initiative: [{ title: 'Сбор макулатуры', ends_at: '2026-12-05T10:00:00Z', hours: 2 }],
    works: [work(1, 'research'), work(2, 'project', { team_work: true })],
    certificates: [
      { code: 'QDM-AAAA-1111', kind: 'volunteer_hours', title: 'Сбор', issued_at: '2026-12-06T05:00:00Z', hours: 2 },
    ],
  }
  const file = { mime_type: 'application/pdf', size_bytes: 1_258_291, storage_path: 'secret/path.pdf' }
  /** As `get_work` answers a committee: no mark, no review, and no name of a file that may hold one */
  const opened = (n: number) => ({
    ...work(n, 'research'),
    body: null,
    links: [],
    cover_path: null,
    author_label: 'Star-9',
    author_id: id(1),
    team_id: null,
    defended: false,
    last_grade: null,
    reviews: null,
    files: [
      { id: 'f1', position: 1, file_name: 'Отчёт.pdf', ...file },
      { id: 'f2', position: 2, file_name: null, ...file },
    ],
  })
  const portfolio = (change: object = {}) =>
    functions({
      committee_student_detail: { data: { ...detail, ...change } },
      get_work: ({ p_work_id }: { p_work_id: string }) => ({ data: p_work_id.endsWith('1') ? opened(1) : null }),
    })

  it('is read with one audited call; the files come from `get_work`, null for what this viewer may not open', async () => {
    portfolio()
    tables({ shortlists: { data: [{ student_id: id(1) }] } })
    const page = await getStudentPortfolio(id(1), 'ru')
    if (page.state !== 'ok') throw new Error(page.state)
    expect(called().filter((name) => name === 'committee_student_detail')).toHaveLength(1)
    expect(called().filter((name) => name === 'get_work')).toHaveLength(2)
    expect(page.saved).toBe(true)
    expect(page.portfolio).toMatchObject({ id: id(1), fullName: 'Сейткали Аружан', hours: { total: 2, actions: 1 } })
    expect(page.portfolio.research).toMatchObject([
      { title: 'Работа 1', files: [{ name: 'Отчёт.pdf', kind: 'pdf' }, { name: 'Файл 2 · PDF' }] },
    ])
    expect(page.portfolio.projects).toMatchObject([{ title: 'Работа 2', team: true, files: null }])
  })

  it('links: those of a public work, which everybody reads; of a work for the school only that it has some', async () => {
    const links = [{ url: 'https://youtu.be/abc', label: 'youtu.be', kind: 'video' }]
    const read = async (visibility: string, of: unknown[] = links) => {
      functions({
        committee_student_detail: { data: { ...detail, works: [work(1, 'research')] } },
        get_work: { data: { ...opened(1), visibility, links: of, files: [] } },
      })
      const page = await getStudentPortfolio(id(1), 'ru')
      if (page.state !== 'ok') throw new Error(page.state)
      return page.portfolio.research[0]!.links
    }
    expect(await read('public')).toMatchObject([{ url: 'https://youtu.be/abc' }])
    expect(await read('school')).toBe('school')
    expect(await read('school', [])).toEqual([])
    portfolio()
    expect(JSON.stringify(await getStudentPortfolio(id(1), 'ru'))).not.toContain('"links":null')
  })

  it('speaks the language of the reader', async () => {
    portfolio()
    const page = await getStudentPortfolio(id(1), 'en')
    if (page.state !== 'ok') throw new Error(page.state)
    expect(page.portfolio).toMatchObject({
      grade: 'Grade 9',
      school: 'BINOM School',
      interests: ['Ecology'],
      research: [{ subject: 'Biology', reviewedOn: '10 December 2026' }],
      certificates: [{ issuedOn: '6 December 2026' }],
      hours: { since: 'December 2026' },
    })
  })

  it('carries no mark, no path and no id of an author, whatever the database answers', async () => {
    portfolio({ works: [work(1, 'research', { grade: 5, last_grade: 5, author_id: id(77) })], email: 'a@b.test' })
    const text = JSON.stringify(await getStudentPortfolio(id(1), 'ru'))
    for (const secret of ['last_grade', 'reviews', 'secret/path', id(77), 'author', 'a@b.test'])
      expect(text).not.toContain(secret)
  })

  it.each([
    { name: 'a student who has closed the profile', error: refused('student_not_found', 'P0002'), state: 'hidden' },
    { name: 'more than 300 portfolios in an hour', error: refused('rate_limited', 'PT429'), state: 'limited' },
  ])('is $state for $name, and nothing else is asked', async ({ error, state }) => {
    functions({ committee_student_detail: error })
    expect(await getStudentPortfolio(id(1), 'ru')).toEqual({ state })
    expect(called()).toEqual(['committee_student_detail'])
    expect(db.queries).toEqual([])
  })

  it('is hidden for an address that is no id, without a view and without an error of the database', async () => {
    for (const typed of ['', 'aru', `${id(1)}x`, '1 or 1=1'])
      expect(await getStudentPortfolio(typed, 'ru')).toEqual({ state: 'hidden' })
    expect(called()).toEqual([])
  })

  it('leaves a seat that is gone to the error screen', async () => {
    functions({ committee_student_detail: refused('forbidden', '42501') })
    await expect(getStudentPortfolio(id(1), 'ru')).rejects.toThrow(/^committee\.student: 42501$/)
  })
})

describe('the shortlist', () => {
  const row = (n: number, change: object = {}) => ({
    student_id: id(n),
    note: null,
    profiles: {
      display_name: `Ученик ${n}.`,
      grade: 11,
      avatar_preset: null,
      skills: ['python'],
      interests: ['ecology'],
      schools: BINOM,
      hours_ledger: [{ hours: 0.1 }, { hours: 0.2 }, { hours: 2.5 }],
      ...change,
    },
  })

  it('is my own, with the note and the hours, and tells no student about a view', async () => {
    tables({ shortlists: { data: [{ ...row(1), note: 'Гранты' }, row(2, { hours_ledger: [], schools: null })] } })
    expect(await getShortlist(reader, 'ru')).toEqual([
      {
        id: id(1),
        name: 'Ученик 1.',
        avatar: null,
        line: '11 класс · Школа BINOM',
        tags: ['python', 'Экология'],
        counts: { hours: 2.8 },
        saved: true,
        note: 'Гранты',
      },
      expect.objectContaining({ id: id(2), line: '11 класс', counts: { hours: 0 }, note: null }),
    ])
    expect(called()).toEqual([])
    expect(db.queries).toMatchObject([{ table: 'shortlists', filters: { owner_id: reader.id } }])
  })

  it('asks for no legal name, contact or birth year', async () => {
    tables({ shortlists: { data: [] } })
    expect(await getShortlist(reader, 'ru')).toEqual([])
    expect(db.queries[0]!.columns).not.toMatch(/full_name|email|phone|birth|private|\*/)
  })
})

describe('«Кто смотрел мой профиль»', () => {
  it('names the institution of every view, and the admin by the role', async () => {
    functions({
      my_profile_views: {
        data: [
          { viewed_at: '2026-12-12T20:30:00Z', institution: 'Demo University' },
          { viewed_at: '2026-12-12T18:00:00Z', institution: 'Demo University' },
          { viewed_at: '2026-12-01T05:00:00Z', institution: 'admin' },
        ],
      },
    })
    const views = await getProfileViews('ru')
    expect(views.map(({ who, date }) => `${who} · ${date}`)).toEqual([
      'Demo University · 13 дек.', // 01:30 in Almaty
      'Demo University · 12 дек.',
      'Администратор Qadam · 1 дек.',
    ])
    expect(new Set(views.map((view) => view.id)).size).toBe(3)
    expect(db.rpc.mock.calls).toEqual([['my_profile_views', { p_limit: 50 }]])
  })
})
