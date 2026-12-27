import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectsState } from '@/features/works/feed-state'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { mockDb, refused, type Answer, type Query } from '../teams/mock-db'

// What the screens of projects and research read (P4 §5.3, §6): which function answers whom, what the cards, the page and the
// form say, and that nothing leaves the server that the database has masked. RLS and the functions are covered by pgTAP.
type Signed = { data: { path: string; signedUrl: string | null }[] | null; error: Error | null }
const db = mockDb()
const createSignedUrls = vi.fn(async (paths: string[]): Promise<Signed> => ({
  data: paths.map((path) => ({ path, signedUrl: `https://files.test/signed/${paths.indexOf(path)}` })),
  error: null,
}))
const client = { ...db.client, storage: { from: () => ({ createSignedUrls }) } }
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }))
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: 'projects' }) =>
    createTranslator({ locale, namespace, messages: { ru, kk, en }[locale] as typeof ru }),
}))
const { getCallWorks, getMyWorks, getWorkForm, getWorkPage, getWorksFeed, getWorkSteps } =
  await import('@/features/works/queries')

const id = '50000000-0000-4000-a000-000000000001'
const who = (change: object = {}) =>
  ({
    id: 'me',
    role: 'student',
    displayName: 'Аружан С.',
    schoolId: 'school',
    grade: 10,
    isStudentMember: true,
    isStaff: false,
    ...change,
  }) as Viewer
const student = who()
const teacher = who({ id: 'teacher', role: 'teacher', grade: null, isStudentMember: false, isStaff: true })
const unconfirmed = who({ isStudentMember: false })
const committee = who({ id: 'reader', role: 'admissions', schoolId: null, grade: null, isStudentMember: false })

type Answers = Record<string, Answer | ((query: Query) => Answer)>
/** By table; a list that nobody described is empty, a single row is null. */
const tables = (answers: Answers) =>
  db.answer.mockImplementation(({ ...query }) => {
    const found = answers[query.table]
    return typeof found === 'function' ? found(query) : (found ?? { data: null })
  })
const functions = (answers: Record<string, Answer>) => db.rpc.mockImplementation((name) => answers[name])
const asked = (table: string) => db.queries.filter((query) => query.table === table)

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
})

// Lists ------------------------------------------------------------------------------------------------------------

const state = (change: Partial<ProjectsState> = {}): ProjectsState => ({
  seg: 'works',
  chip: 'all',
  subject: null,
  page: 1,
  ...change,
})
/** Reviewed an hour before the one with the number below */
const row = (n: number, change: object = {}) => ({
  id: `w-${String(n).padStart(3, '0')}`,
  type: 'project',
  title: `Работа ${n}`,
  subject: 'physics',
  cover_path: null,
  author_label: 'Star-9',
  reviewed_at: new Date(Date.UTC(2026, 11, 18, 7 - n)).toISOString(),
  team_id: null,
  ...change,
})
const many = (n: number, change: object = {}) => Array.from({ length: n }, (_, i) => row(i, change))
type Range = { p_limit: number; p_offset: number; p_query?: string }
/** `school_works` and `showcase_works`: a part of their rows, as asked for */
const listed = (rows: object[] | ((query?: string) => object[])) =>
  db.rpc.mockImplementation((_name, args) => {
    const { p_limit, p_offset, p_query } = args as Range
    return { data: (Array.isArray(rows) ? rows : rows(p_query)).slice(p_offset, p_offset + p_limit) }
  })
const ranges = () => db.rpc.mock.calls.map(([, args]) => [(args as Range).p_offset, (args as Range).p_limit])

describe('the works of the school', () => {
  it.each([
    { name: 'a confirmed student', viewer: student, rpc: 'school_works', scope: {} },
    { name: 'the staff', viewer: teacher, rpc: 'school_works', scope: {} },
    {
      name: 'an account the school has not confirmed',
      viewer: unconfirmed,
      rpc: 'showcase_works',
      scope: { p_school_id: 'school' },
    },
    { name: 'a committee', viewer: committee, rpc: 'showcase_works', scope: { p_school_id: undefined } },
  ])('come to $name from $rpc, and never from the table', async ({ viewer, rpc, scope }) => {
    listed(many(2))
    expect((await getWorksFeed(viewer, state(), 'ru')).items).toHaveLength(2)
    expect(db.rpc.mock.calls).toEqual([
      [rpc, { p_query: undefined, p_type: undefined, p_limit: 25, p_offset: 0, ...scope }],
    ])
    expect(db.queries).toEqual([])
  })

  it('are only projects or only research under their chip', async () => {
    listed([])
    await getWorksFeed(student, state({ chip: 'project' }), 'ru')
    await getWorksFeed(student, state({ chip: 'research' }), 'ru')
    expect(db.rpc.mock.calls.map(([, args]) => (args as { p_type?: string }).p_type)).toEqual(['project', 'research'])
  })

  it('make a card that says what the function says, and nothing of a path or a team', async () => {
    listed([
      row(0, { cover_path: `${id}/cover.jpg`, team_id: 'team' }),
      row(1, { author_label: null, type: 'research' }),
    ])
    tables({ teams: { data: [] } })
    expect((await getWorksFeed(student, state(), 'en')).items).toEqual([
      {
        id: 'w-000',
        href: '/projects/w-000',
        type: 'project',
        title: 'Работа 0',
        subject: 'Physics',
        coverUrl: 'https://files.test/signed/0',
        author: 'Star-9',
        status: null,
        meta: '18 Dec',
        wanted: null,
      },
      {
        id: 'w-001',
        href: '/projects/w-001',
        type: 'research',
        title: 'Работа 1',
        subject: 'Physics',
        coverUrl: null,
        author: null,
        status: null,
        meta: '18 Dec',
        wanted: null,
      },
    ])
  })

  it.each([
    { rows: 24, page: 1, shown: 24, more: false, asks: [[0, 25]] },
    { rows: 25, page: 1, shown: 24, more: true, asks: [[0, 25]] },
    // The functions give at most 60 rows in one call.
    {
      rows: 73,
      page: 3,
      shown: 72,
      more: true,
      asks: [
        [0, 60],
        [60, 60],
      ],
    },
    // Exactly as many as wanted: only the next call knows whether there are more.
    {
      rows: 121,
      page: 5,
      shown: 120,
      more: true,
      asks: [
        [0, 60],
        [60, 60],
        [120, 60],
      ],
    },
    {
      rows: 60,
      page: 3,
      shown: 60,
      more: false,
      asks: [
        [0, 60],
        [60, 60],
      ],
    },
  ])('$rows of them on page $page: $shown cards, more: $more', async ({ rows, page, shown, more, asks }) => {
    listed(many(rows))
    const feed = await getWorksFeed(student, state({ page }), 'ru')
    expect(feed.items.map((item) => item.id)).toEqual(many(shown).map((one) => one.id))
    expect(feed.more).toBe(more)
    expect(ranges()).toEqual(asks)
  })

  it('shows a work once when another one pushes it into the next call', async () => {
    db.rpc.mockReturnValueOnce({ data: many(60) }).mockReturnValueOnce({ data: [row(59), row(60)] })
    const { items } = await getWorksFeed(student, state({ page: 3 }), 'ru')
    expect(items).toHaveLength(61)
    expect(new Set(items.map((item) => item.id)).size).toBe(61)
  })

  it('throws what the database refuses, instead of an empty list', async () => {
    db.rpc.mockReturnValue(refused('permission denied', '42501'))
    await expect(getWorksFeed(student, state(), 'ru')).rejects.toThrow('42501')
  })
})

describe('the covers of a list', () => {
  it('are signed in one call, and only those of the page', async () => {
    listed(many(25).map((one) => ({ ...one, cover_path: `${one.id}/cover.jpg` })))
    const { items } = await getWorksFeed(student, state(), 'ru')
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(createSignedUrls.mock.calls[0]![0]).toHaveLength(24)
    expect(items.every((item, i) => item.coverUrl === `https://files.test/signed/${i}`)).toBe(true)
  })

  it('may be missing: the work is shown without its picture', async () => {
    listed([row(0, { cover_path: 'a/1.jpg' }), row(1, { cover_path: 'b/2.jpg' })])
    createSignedUrls.mockResolvedValueOnce({
      data: [
        { path: 'a/1.jpg', signedUrl: null },
        { path: 'b/2.jpg', signedUrl: 'https://files.test/b' },
      ],
      error: null,
    })
    expect((await getWorksFeed(student, state(), 'ru')).items.map((item) => item.coverUrl)).toEqual([
      null,
      'https://files.test/b',
    ])
    createSignedUrls.mockResolvedValueOnce({ data: null, error: new Error('Storage is down') })
    expect((await getWorksFeed(student, state(), 'ru')).items.map((item) => item.coverUrl)).toEqual([null, null])
  })
})

describe('a subject', () => {
  const chemistry = state({ subject: 'chemistry' })

  it('is searched by its key; a mention in the text is no match', async () => {
    const found = (n: number, id: string, subject: string | null) => row(n, { id, subject })
    listed(() => [found(1, 'c', 'chemistry'), found(2, 'x', 'art'), found(4, 'y', null), found(5, 'a', 'chemistry')])
    const { items, more } = await getWorksFeed(student, chemistry, 'kk')
    expect(db.rpc.mock.calls.map(([, args]) => (args as Range).p_query)).toEqual(['chemistry'])
    expect(items.map((item) => [item.id, item.subject])).toEqual([
      ['c', 'Химия'],
      ['a', 'Химия'],
    ])
    expect(more).toBe(false)
  })

  it('reads on until the page is full, however many works only mention it', async () => {
    const rows = [
      ...many(100, { subject: 'art' }),
      ...Array.from({ length: 30 }, (_, i) => row(100 + i, { subject: 'chemistry' })),
    ]
    listed(() => rows)
    const { items, more } = await getWorksFeed(student, chemistry, 'ru')
    expect(items.map((item) => item.id)).toEqual(rows.slice(100, 124).map((one) => one.id))
    expect(more).toBe(true)
    // In the largest steps that the functions allow
    expect(ranges()).toEqual([
      [0, 60],
      [60, 60],
      [120, 60],
    ])
  })

  it('that is none of ours is shown as it was written', async () => {
    listed([row(0, { subject: ' робототехника' }), row(1, { subject: '  ' }), row(2, { subject: null })])
    expect((await getWorksFeed(student, state(), 'ru')).items.map((item) => item.subject)).toEqual([
      'Робототехника',
      null,
      null,
    ])
  })
})

const role = (title: string, sort_order: number, change: object = {}) => ({
  title,
  slots: 2,
  filled_count: 1,
  is_open: true,
  sort_order,
  ...change,
})
/** One that looks for an editor first */
const team = (change: object = {}) => ({
  id: 'team',
  team_roles: [role('дизайнер', 2), role('editor', 1)],
  team_members: [{ user_id: 'lead' }],
  hackathon_teams: null,
  ...change,
})

describe('«Ищут: …»', () => {
  const wanted = async (found: object[]) => {
    listed([row(0, { team_id: 'team' }), row(1)])
    tables({ teams: { data: found } })
    return (await getWorksFeed(student, state(), 'ru')).items.map((item) => item.wanted)
  }
  const at = (status: string, max_team_size = 5) => ({ hackathons: { status, max_team_size } })

  it('names the first open role of the team', async () => {
    expect(await wanted([team()])).toEqual(['editor', null])
    expect(asked('teams').map((query) => query.filters)).toEqual([{ school_id: 'school', is_recruiting: true }])
    expect(
      await wanted([
        team({
          team_roles: [role('a', 0, { is_open: false }), role('b', 1, { filled_count: 2 }), role('дизайнер', 2)],
        }),
      ]),
    ).toEqual(['дизайнер', null])
  })

  it.each([
    ['its hackathon has begun', { hackathon_teams: at('in_progress') }],
    ['the hackathon allows no more people', { hackathon_teams: at('registration_open', 1) }],
    ['every role is taken', { team_roles: [role('editor', 1, { filled_count: 2 })] }],
    ['no role was described', { team_roles: [] }],
  ])('is not said when %s', async (_name, change) => {
    expect(await wanted([team(change)])).toEqual([null, null])
  })

  it('is said while the hackathon still takes teams', async () => {
    expect(await wanted([team({ hackathon_teams: at('announced') })])).toEqual(['editor', null])
    expect(await wanted([team({ hackathon_teams: at('registration_open') })])).toEqual(['editor', null])
  })

  it('needs no question when no work has a team, and throws when the question fails', async () => {
    listed(many(3))
    await getWorksFeed(student, state(), 'ru')
    expect(db.queries).toEqual([])

    listed([row(0, { team_id: 'team' })])
    tables({ teams: refused('permission denied', '42501') })
    await expect(getWorksFeed(student, state(), 'ru')).rejects.toThrow('42501')
  })
})

/** A work of mine, last touched on the 1st, as the table returns it */
const mine = (name: string, change: object = {}) => ({
  id: name,
  type: 'project',
  title: name,
  subject: 'physics',
  cover_path: null,
  status: 'draft',
  author_id: 'me',
  team_id: null,
  submitted_at: null,
  reviewed_at: null,
  updated_at: '2026-12-01T07:00:00Z',
  work_files: [] as object[],
  teams: null as object | null,
  ...change,
})
const members = (...ids: string[]) => ({ team_members: ids.map((user_id) => ({ user_id })) })

describe('Мои', () => {
  const feed = (rows: object[], change: Partial<ProjectsState> = {}, viewer = student) => {
    tables({ works: { data: rows }, teams: { data: [] } })
    return getWorksFeed(viewer, state({ chip: 'mine', ...change }), 'ru')
  }

  it('are what I or my team have written, also for somebody who may read more', async () => {
    const rows = [
      mine('own'),
      mine('of my team', { author_id: 'friend', team_id: 't', teams: members('friend', 'me') }),
      mine('of another team', { author_id: 'friend', team_id: 'u', teams: members('friend') }),
      mine('of a student', { author_id: 'student' }),
    ]
    expect((await feed(rows)).items.map((item) => item.id)).toEqual(['own', 'of my team'])
    expect((await feed(rows, {}, teacher)).items).toEqual([])
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('show their status and the day of the last step, the latest first', async () => {
    const files = (n: number) => ({ work_files: Array.from({ length: n }, (_, i) => ({ id: `f-${i}` })) })
    const { items } = await feed([
      mine('draft', { updated_at: '2026-12-05T07:00:00Z', ...files(2) }),
      mine('sent', { status: 'submitted', submitted_at: '2026-12-12T20:00:00Z', ...files(5) }),
      mine('returned', {
        status: 'needs_revision',
        submitted_at: '2026-12-02T07:00:00Z',
        reviewed_at: '2026-12-10T07:00:00Z',
        updated_at: '2026-12-20T07:00:00Z',
        ...files(1),
      }),
      mine('accepted', {
        status: 'reviewed',
        submitted_at: '2026-12-02T07:00:00Z',
        reviewed_at: '2026-12-15T07:00:00Z',
      }),
    ])
    expect(items.map(({ id, status, meta, author, href }) => [id, status, meta, author, href])).toEqual([
      ['accepted', 'reviewed', '15 дек.', null, '/projects/accepted'],
      // Midnight of Almaty has passed.
      ['sent', 'submitted', '5 файлов · 13 дек.', null, '/projects/sent'],
      ['returned', 'needs_revision', '1 файл · 10 дек.', null, '/projects/returned'],
      ['draft', 'draft', '2 файла · 5 дек.', null, '/projects/draft'],
    ])
    // The table of the desktop has a column for the day alone
    expect(items.map((item) => item.updated)).toEqual(items.map((item) => item.meta!.split(' · ').at(-1)))
  })

  it('take one question for all of them, page by page and by subject', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => mine(`n-${i}`, { subject: i < 27 ? 'chemistry' : 'art' }))
    const chemistry = await feed(rows, { subject: 'chemistry' })
    expect([chemistry.items.length, chemistry.more]).toEqual([24, true])
    expect(asked('works')).toHaveLength(1)
    const all = await feed(rows, { subject: 'chemistry', page: 2 })
    expect([all.items.length, all.more]).toEqual([27, false])
    const page = await feed(rows.slice(0, 24))
    expect([page.items.length, page.more]).toEqual([24, false])
  })

  it('say whom my team looks for', async () => {
    tables({
      works: { data: [mine('of my team', { team_id: 'team', teams: members('me') })] },
      teams: {
        data: [
          {
            id: 'team',
            team_roles: [{ title: 'дизайнер', slots: 1, filled_count: 0, is_open: true, sort_order: 0 }],
            team_members: [{ user_id: 'me' }],
            hackathon_teams: null,
          },
        ],
      },
    })
    expect((await getMyWorks(student, 'ru', 3)).map((item) => item.wanted)).toEqual(['дизайнер'])
  })

  it('are cut for Home and the profile', async () => {
    tables({ works: { data: ['a', 'b', 'c'].map((name) => mine(name)) } })
    expect((await getMyWorks(student, 'ru', 2)).map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('throw when the database fails', async () => {
    tables({ works: refused('timeout', '57014') })
    await expect(getMyWorks(student, 'ru', 3)).rejects.toThrow('57014')
    await expect(getWorkSteps(student)).rejects.toThrow('57014')
  })
})

describe('getCallWorks', () => {
  it('offers my own works that can still be changed, are not anonymous and have no team', async () => {
    tables({ works: { data: [{ id: 'w-1', title: 'Умная теплица' }] } })
    expect(await getCallWorks(student)).toEqual([{ id: 'w-1', title: 'Умная теплица' }])
    expect(asked('works').map(({ filters }) => filters)).toEqual([
      { author_id: 'me', status: ['draft', 'needs_revision'], 'author_display!': 'anonymous', team_id: null },
    ])
  })

  it('throws when the database fails', async () => {
    tables({ works: refused('timeout', '57014') })
    await expect(getCallWorks(student)).rejects.toThrow('57014')
  })
})

describe('getWorkSteps', () => {
  it('names the work that was returned last, my newest draft and how many were accepted', async () => {
    const team = { author_id: 'friend', team_id: 't', teams: members('friend', 'me') }
    tables({
      works: {
        data: [
          mine('draft of a friend', { ...team, updated_at: '2026-12-09T07:00:00Z' }),
          mine('old draft'),
          mine('draft', { updated_at: '2026-12-03T07:00:00Z' }),
          mine('returned', { status: 'needs_revision', reviewed_at: '2026-12-04T07:00:00Z' }),
          mine('returned to the team', { ...team, status: 'needs_revision', reviewed_at: '2026-12-06T07:00:00Z' }),
          mine('accepted', { status: 'reviewed', reviewed_at: '2026-12-07T07:00:00Z' }),
          mine('accepted from the team', { ...team, status: 'reviewed', reviewed_at: '2026-12-08T07:00:00Z' }),
          mine('of a student', { author_id: 'student', status: 'reviewed' }),
        ],
      },
    })
    expect(await getWorkSteps(student)).toEqual({
      needsRevision: { id: 'returned to the team' },
      draft: { id: 'draft' },
      reviewed: 2,
    })
  })

  it('has nothing to say before the first work', async () => {
    tables({ works: { data: [] } })
    expect(await getWorkSteps(student)).toEqual({ needsRevision: null, draft: null, reviewed: 0 })
  })
})

// One work ---------------------------------------------------------------------------------------------------------

const PDF = 'application/pdf'
/** The answer of `get_work` to a schoolmate: a public research work, signed with the pseudonym */
const masked = (change: object = {}) => ({
  id,
  type: 'research',
  title: 'Качество воды',
  summary: 'Коротко',
  body: 'Мы взяли пробы.',
  subject: 'chemistry',
  tags: ['вода'],
  links: [{ url: 'https://youtu.be/abc', label: 'Сайт Омаровой' }, { url: 'http://unsafe.test' }],
  cover_path: `${id}/cover-path.jpg`,
  status: 'reviewed',
  visibility: 'school',
  author_display: 'pseudonym',
  author_id: null as string | null,
  team_id: null as string | null,
  author_label: 'Star-9' as string | null,
  reviewed_at: '2026-12-18T07:00:00Z',
  defended: false,
  is_mine: false,
  can_edit: false,
  reviews: null as object[] | null,
  files: [
    {
      id: 'f-1',
      position: 1,
      file_name: null,
      mime_type: PDF,
      size_bytes: 1_887_437,
      storage_path: `${id}/pdf-path.pdf`,
    },
    {
      id: 'f-2',
      position: 2,
      file_name: null,
      mime_type: 'image/png',
      size_bytes: 40_960,
      storage_path: `${id}/png-path.png`,
    },
  ],
  ...change,
})
/** The row of the table: for the author, the team, the staff and the committee */
const stored = (change: object = {}) => ({
  author_id: 'me',
  reviewer_id: 'teacher',
  revision_count: 0,
  is_hidden: false,
  created_at: '2026-12-10T07:00:00Z',
  submitted_at: '2026-12-15T07:00:00Z',
  schools: { name_ru: 'Школа BINOM', name_kk: 'BINOM мектебі', name_en: null },
  hackathons: null as object | null,
  teams: null as object | null,
  type: 'research',
  title: 'Качество воды',
  summary: 'Коротко',
  body: 'Мы взяли пробы.',
  subject: 'chemistry',
  tags: ['вода'],
  links: [{ url: 'https://youtu.be/abc', label: 'Сайт Омаровой' }, { url: 'http://unsafe.test' }],
  visibility: 'school',
  author_display: 'pseudonym',
  updated_at: '2026-12-16T07:00:00.123456+00:00',
  ...change,
})
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
const hackathon = (change: object = {}) => ({
  id: 'hack',
  title: 'BINOM Hack',
  status: 'in_progress',
  submission_deadline: null as string | null,
  ends_at: ago(-1),
  ...change,
})
const review = (day: number, change: object = {}) => ({
  decision: 'reviewed',
  grade: null as number | null,
  comment: null as string | null,
  defended_at: null as string | null,
  created_at: `2026-12-${day}T07:00:00Z`,
  reviewer: 'Гульнара С.',
  ...change,
})
const page = (
  viewer: Viewer,
  work: object | null,
  answers: Answers = {},
  rest: Record<string, Answer> = {},
  locale: Locale = 'ru',
) => {
  functions({ get_work: { data: work }, ...rest })
  tables({ schools: { data: { name_ru: 'Моя школа', name_kk: null, name_en: null } }, ...answers })
  return getWorkPage(viewer, id, locale)
}
const ownPage = async (work: object, change: object = {}, answers: Answers = {}, rest: Record<string, Answer> = {}) =>
  (await page(
    student,
    masked({ is_mine: true, reviews: [], ...work }),
    { works: { data: stored(change) }, ...answers },
    rest,
  ))!.own!

describe('getWorkPage', () => {
  it('has no page for whoever may not see the work, whatever else can be read', async () => {
    expect(await page(teacher, null, { works: { data: stored() } })).toBeNull()
    expect(db.rpc.mock.calls).toEqual([['get_work', { p_work_id: id }]])
  })

  it('tells a schoolmate what the function tells, in neutral words', async () => {
    const found = await page(student, masked())
    expect(found).toEqual({
      id,
      type: 'research',
      title: 'Качество воды',
      description: 'Мы взяли пробы.',
      subject: 'Химия',
      tags: ['вода'],
      links: [{ url: 'https://youtu.be/abc', label: 'youtu.be', kind: 'video' }],
      files: [
        { id: 'f-1', position: 1, name: 'Файл 1 · PDF', kind: 'pdf', sizeLabel: '1,8 МБ', thumbUrl: null },
        {
          id: 'f-2',
          position: 2,
          name: 'Файл 2 · PNG',
          kind: 'image',
          sizeLabel: '40 кБ',
          thumbUrl: 'https://files.test/signed/1',
        },
      ],
      coverUrl: 'https://files.test/signed/0',
      author: 'Star-9',
      defended: false,
      reviewedOn: '18 дек. 2026 г.',
      status: 'reviewed',
      visibility: 'school',
      authorDisplay: 'pseudonym',
      authorCard: null,
      school: 'Моя школа',
      wanted: null,
      own: null,
    })
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(asked('profiles')).toEqual([])
  })

  it('keeps the author of a masked work to itself, also when the database names him to the staff', async () => {
    const work = masked({ author_id: 'the author', author_label: 'Аружан С.', reviews: [review(18, { grade: 5 })] })
    const found = await page(teacher, work, { works: { data: stored({ author_id: 'the author' }) } })
    expect(found).toMatchObject({ author: 'Аружан С.', authorCard: null, own: null, school: 'Школа BINOM' })
    expect(asked('profiles')).toEqual([])
    const text = JSON.stringify(found)
    for (const secret of ['the author', '-path', '"grade"', 'reviewer']) expect(text).not.toContain(secret)
  })

  it('opens a small card behind the name, without the id', async () => {
    const work = masked({ author_display: 'name', author_id: 'the author', author_label: 'Аружан С.' })
    const profile = { display_name: 'Аружан С.', avatar_preset: 'rocket', grade: 10, skills: ['python'] }
    const found = await page(student, work, { profiles: { data: profile } })
    expect(found!.authorCard).toEqual({ name: 'Аружан С.', avatar: 'rocket', grade: '10 класс', skills: ['python'] })
    expect(asked('profiles')).toMatchObject([
      { columns: 'display_name, avatar_preset, grade, skills', filters: { id: 'the author' } },
    ])
    expect(JSON.stringify(found)).not.toContain('the author')

    const odd = { ...profile, avatar_preset: 'https://evil.test/me.png', grade: null }
    expect((await page(student, work, { profiles: { data: odd } }))!.authorCard).toMatchObject({
      avatar: null,
      grade: null,
    })
    // The profile of an account that the school no longer confirms
    expect((await page(student, work))!.authorCard).toBeNull()
    // The function names nobody: a guest's view, an unconfirmed account
    expect((await page(unconfirmed, { ...work, author_id: null }))!.authorCard).toBeNull()
    // My own name needs no card.
    const mine = { works: { data: stored() }, profiles: { data: profile } }
    expect((await page(student, { ...work, is_mine: true }, mine))!.authorCard).toBeNull()
  })

  it('takes the original names of the files only from the function', async () => {
    const files = masked().files.map((file) => ({ ...file, file_name: `Отчёт ${file.position}.pdf` }))
    expect((await page(student, masked({ files })))!.files.map((file) => file.name)).toEqual([
      'Отчёт 1.pdf',
      'Отчёт 2.pdf',
    ])
  })

  it('names the school of the work', async () => {
    const other = { school: { ru: 'Другая школа', kk: 'Басқа мектеп', en: null } }
    const open = masked({ visibility: 'public' })
    // The row knows it best, then the function for everybody, then it is my own school.
    expect((await page(teacher, open, { works: { data: stored() } }, {}, 'kk'))!.school).toBe('BINOM мектебі')
    expect(db.rpc).toHaveBeenCalledTimes(1)
    expect((await page(student, open, {}, { showcase_work: { data: other } }, 'kk'))!.school).toBe('Басқа мектеп')
    expect((await page(student, open, {}, { showcase_work: { data: other } }, 'en'))!.school).toBe('Другая школа')
    expect((await page(student, open, {}, { showcase_work: { data: null } }))!.school).toBe('Моя школа')
    expect((await page(committee, masked()))!.school).toBe('')
  })

  it('knows that a report keeps the work out of the showcase: its row says so, or the showcase has no such page', async () => {
    const open = masked({ visibility: 'public' })
    const row = (public_hold: boolean) => ({ works: { data: stored({ public_hold }) } })
    const there = { showcase_work: { data: { school: { ru: 'Другая школа', kk: 'Басқа мектеп', en: null } } } }
    expect((await page(teacher, open, row(true)))!.held).toBe(true)
    expect(await page(teacher, open, row(false))).not.toHaveProperty('held')
    expect((await page(student, open, {}, { showcase_work: { data: null } }))!.held).toBe(true)
    expect(await page(student, open, {}, there)).not.toHaveProperty('held')
    // A work for the school alone was never there
    expect(await page(student, masked())).not.toHaveProperty('held')
  })

  // The card in the list has said «Ищут: …» (US-WORK-08: «so that I get ideas and find teams»)
  describe('the place in its team', () => {
    const signed = masked({ author_display: 'name', author_label: 'Аружан С.', team_id: 'team' })
    const wanted = async (viewer: Viewer, work: object, found = team(), row: object | null = null) =>
      (await page(viewer, work, { teams: { data: [found] }, works: { data: row } }))!.wanted

    it('is told to a schoolmate, with the way to the team', async () => {
      expect(await wanted(student, signed)).toEqual({ teamId: 'team', role: 'editor' })
      expect(asked('teams').map((query) => query.filters)).toEqual([{ school_id: 'school', is_recruiting: true }])
    })

    it('is told to nobody next to a pseudonym, though the database names the team to the staff (N5)', async () => {
      for (const author_display of ['pseudonym', 'anonymous']) {
        expect(await wanted(teacher, { ...signed, author_display }, team(), stored({ author_display }))).toBeNull()
      }
      expect(asked('teams')).toEqual([])
    })

    it('has gone when the team is complete', async () => {
      const taken = [role('дизайнер', 2, { filled_count: 2 }), role('editor', 1, { filled_count: 2 })]
      expect(await wanted(student, signed, team({ team_roles: taken }))).toBeNull()
      expect(
        await wanted(student, signed, team({ hackathon_teams: { hackathons: { status: 'in_progress' } } })),
      ).toBeNull()
    })

    // The staff may open them, but no list shows such a card.
    it.each([
      ['has not been checked', { status: 'submitted' }, {}],
      ['is for its author alone', { visibility: 'private' }, {}],
      ['was hidden by the school', {}, { is_hidden: true }],
    ])('is not told of a work that %s', async (_name, change, row) => {
      expect(await wanted(teacher, signed, team(), stored())).toEqual({ teamId: 'team', role: 'editor' })
      expect(await wanted(teacher, { ...signed, ...change }, team(), stored(row))).toBeNull()
    })

    it('is no news to the team itself: its page has the team', async () => {
      const own = { ...signed, is_mine: true, reviews: [] }
      expect(await wanted(student, own, team(), stored())).toBeNull()
      expect(asked('teams')).toEqual([])
    })
  })

  it('calls a returned work not «Проверено»', async () => {
    expect((await page(student, masked({ status: 'needs_revision' })))!.reviewedOn).toBeNull()
  })
})

describe('the part of the author and the team', () => {
  it('tells the way of the work and what the teacher has said', async () => {
    const reviews = [
      review(18, { grade: 5, comment: 'Отличные графики', defended_at: '2026-12-18T07:00:00Z' }),
      review(12, { decision: 'needs_revision', comment: 'Подпиши оси' }),
    ]
    const own = await ownPage(
      { reviews, can_edit: false, defended: true },
      { revision_count: 1 },
      { certificates: { count: 1 } },
    )
    expect(own).toEqual({
      isAuthor: true,
      canEdit: false,
      round: 2,
      timeline: [
        { kind: 'defended', date: '18 дек.' },
        { kind: 'reviewed', date: '18 дек.' },
        { kind: 'submitted', date: '15 дек.' },
        { kind: 'needs_revision', date: '12 дек.' },
        { kind: 'created', date: '10 дек.' },
      ],
      feedback: {
        decision: 'reviewed',
        reviewer: 'Гульнара С.',
        comment: 'Отличные графики',
        grade: 5,
        date: '18 дек.',
      },
      hidden: null,
      team: null,
      hackathon: null,
      final: false,
      hasCertificate: true,
    })
    expect(asked('certificates')[0]!.filters).toEqual({
      recipient_id: 'me',
      work_id: id,
      kind: 'project_defense',
      status: 'issued',
    })
    expect(asked('notifications')).toEqual([])
    expect(db.rpc).toHaveBeenCalledTimes(1)
  })

  it('keeps the words of the review when the defence is recorded later', async () => {
    const first = review(16, { grade: 4, comment: 'Хорошо', reviewer: 'Айдос М.' })
    const defence = review(18, { grade: 5, defended_at: '2026-12-18T07:00:00Z' })
    const returned = review(12, { decision: 'needs_revision', comment: 'Подпиши оси' })
    expect((await ownPage({ reviews: [defence, first, returned] })).feedback).toEqual({
      decision: 'reviewed',
      reviewer: 'Айдос М.',
      comment: 'Хорошо',
      grade: 5,
      date: '16 дек.',
    })
    // An older request to change something is not what the teacher says about the accepted work.
    expect((await ownPage({ reviews: [defence, returned] })).feedback).toMatchObject({ comment: null, date: '18 дек.' })
    expect(await ownPage({ reviews: null })).toMatchObject({ feedback: null, hasCertificate: false })
  })

  it('says why the school has hidden the work, when the notification still tells', async () => {
    const notified = (payload: unknown) => ({ notifications: { data: { payload } } })
    const own = await ownPage({}, { is_hidden: true }, notified({ work_id: id, reason: 'Личные данные' }))
    expect(own.hidden).toEqual({ reason: 'Личные данные' })
    expect(asked('notifications')[0]!.filters).toEqual({ kind: 'work.hidden', 'payload->>work_id': id })
    expect((await ownPage({}, { is_hidden: true })).hidden).toEqual({ reason: null })
    expect((await ownPage({}, { is_hidden: true }, notified({ work_id: id, reason: null }))).hidden).toEqual({
      reason: null,
    })
  })

  it('hidden by reports until the school decides: that is all it says, and an old reason is not looked for', async () => {
    expect((await ownPage({}, { is_hidden: true, hidden_reason: 'reports' })).hidden).toBe('reports')
    expect(asked('notifications')).toEqual([])
    expect((await ownPage({}, { is_hidden: true, hidden_reason: 'moderation' })).hidden).toEqual({ reason: null })
    // Out of the showcase alone, the school still sees it
    expect((await ownPage({}, { public_hold: true })).hidden).toBeNull()
  })

  it('lists the team, the owner first, and counts those whose name nobody may read', async () => {
    const member = (
      user_id: string,
      day: number,
      is_lead = false,
      profiles: object | null = { display_name: user_id, avatar_preset: null },
    ) => ({
      user_id,
      is_lead,
      joined_at: `2026-12-0${day}T07:00:00Z`,
      profiles,
    })
    const teams = {
      id: 'team',
      name: 'Smart Astana',
      owner_id: 'owner',
      team_members: [
        member('late', 5),
        member('early', 2),
        member('gone', 1, false, null),
        member('lead', 3, true),
        member('owner', 4, true, { display_name: 'owner', avatar_preset: 'rocket' }),
      ],
    }
    const own = await ownPage({}, { author_id: 'owner', teams })
    expect(own.isAuthor).toBe(false)
    expect(own.team).toEqual({
      id: 'team',
      name: 'Smart Astana',
      members: [
        { name: 'owner', avatar: 'rocket' },
        { name: 'lead', avatar: null },
        { name: 'early', avatar: null },
        { name: 'late', avatar: null },
      ],
      total: 5,
    })
  })

  it('knows the final materials of a hackathon from its function', async () => {
    const hackathons = hackathon({ status: 'judging' })
    const handed = (work_id: string) => ({ hackathon_submissions: { data: [{ team_id: 'team', work_id }] } })
    const final = await ownPage({}, { hackathons }, {}, handed(id))
    expect([final.hackathon, final.final]).toEqual([{ id: 'hack', title: 'BINOM Hack', open: false }, true])
    expect(db.rpc).toHaveBeenCalledWith('hackathon_submissions', { p_hackathon_id: 'hack' })
    expect((await ownPage({}, { hackathons }, {}, handed('another work'))).final).toBe(false)
  })

  it.each([
    ['while it runs', { status: 'in_progress' }, true],
    ['until its deadline, not until its end', { status: 'in_progress', submission_deadline: ago(1) }, false],
    ['until its end, when it has no deadline', { status: 'in_progress', ends_at: ago(1) }, false],
    ['not before it has begun', { status: 'registration_open' }, false],
    ['not once the results are being prepared', { status: 'judging' }, false],
  ])('knows that the hackathon takes materials %s', async (_name, change, open) => {
    const rest = { hackathon_submissions: { data: [] } }
    expect((await ownPage({}, { hackathons: hackathon(change) }, {}, rest)).hackathon?.open).toBe(open)
  })
})

describe('a failure of the database', () => {
  const failure = refused('timeout', '57014')
  const named = { author_display: 'name', author_id: 'the author' }
  it.each<[string, () => Promise<unknown>]>([
    ['the work', () => page(student, null, {}, { get_work: failure })],
    ['its row', () => page(student, masked(), { works: failure })],
    ['the author', () => page(student, masked(named), { profiles: failure })],
    ['the school', () => page(student, masked(), { schools: failure })],
    [
      'the school of a public work',
      () => page(student, masked({ visibility: 'public' }), {}, { showcase_work: failure }),
    ],
    ['the certificate', () => ownPage({}, {}, { certificates: failure })],
    ['the reason', () => ownPage({}, { is_hidden: true }, { notifications: failure })],
    ['the final materials', () => ownPage({}, { hackathons: { id: 'h' } }, {}, { hackathon_submissions: failure })],
  ])('is thrown, not shown as something missing: %s', async (_name, run) => {
    await expect(run()).rejects.toThrow('57014')
  })
})

// The form ---------------------------------------------------------------------------------------------------------

describe('getWorkForm', () => {
  const answers: Answers = {
    profile_private: { data: { pseudonym: 'Star-9', author_display_default: 'anonymous' } },
    work_files: { data: [{ size_bytes: 1000 }, { size_bytes: 234 }] },
    profiles: { data: [{ id: 'teacher', display_name: 'Гульнара С.', staff_title: 'Биология' }] },
  }
  const form = (
    work: object | null,
    change: object = {},
    { viewer = student, rest = {}, more = {} }: { viewer?: Viewer; rest?: Record<string, Answer>; more?: Answers } = {},
  ) => {
    functions({ get_work: { data: work }, ...rest })
    tables({ ...answers, works: { data: stored(change) }, ...more })
    return getWorkForm(viewer, { id }, 'ru')
  }

  it('starts empty, with my default signature and the teachers of my school', async () => {
    tables(answers)
    expect(await getWorkForm(student, {}, 'ru')).toEqual({
      viewerId: 'me',
      values: {
        id: null,
        type: null,
        title: '',
        description: '',
        subject: '',
        tags: [],
        links: [],
        visibility: 'school',
        authorDisplay: 'anonymous',
        reviewerId: null,
      },
      version: null,
      status: null,
      files: [],
      hasCover: false,
      signature: { pseudonym: 'Star-9', name: 'Аружан С.', young: false },
      young: false,
      author: null,
      team: null,
      withOthers: false,
      hackathon: null,
      handInAt: null,
      reviewers: [{ id: 'teacher', name: 'Гульнара С.', meta: 'Биология' }],
      usedBytes: 1234,
      round: 1,
      feedback: null,
      final: false,
    })
    expect(asked('profile_private')[0]!.filters).toEqual({ user_id: 'me' })
    expect(asked('work_files')[0]!.filters).toEqual({ uploaded_by: 'me' })
    expect(asked('profiles')[0]!.filters).toMatchObject({ school_id: 'school', teacher_status: 'verified' })
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('starts as a project for a hackathon that I can see', async () => {
    const hackathon = { id: 'hack', title: 'BINOM Hack' }
    tables({ ...answers, hackathons: { data: hackathon } })
    expect(await getWorkForm(student, { hackathonId: 'hack' }, 'ru')).toMatchObject({
      values: { type: 'project' },
      hackathon,
    })
    tables(answers)
    expect(await getWorkForm(student, { hackathonId: 'hidden' }, 'ru')).toMatchObject({
      values: { type: null },
      hackathon: null,
    })
  })

  it.each([
    ['a younger student', { grade: 8 }, true],
    ['a student without a grade', { grade: null }, true],
    ['an older student', { grade: 9 }, false],
    ['a teacher', { role: 'teacher', grade: null }, false],
  ])('warns %s that guests do not read the name: $2', async (_name, change, young) => {
    tables(answers)
    expect((await getWorkForm(who(change), {}, 'ru'))!.signature!.young).toBe(young)
  })

  it('opens my work as it is saved', async () => {
    const files = masked().files.map((file) => ({ ...file, file_name: `Отчёт ${file.position}.pdf` }))
    const found = await form(masked({ is_mine: true, status: 'needs_revision', files }), { revision_count: 2 })
    expect(found).toMatchObject({
      values: {
        id,
        type: 'research',
        title: 'Качество воды',
        description: 'Мы взяли пробы.',
        subject: 'chemistry',
        tags: ['вода'],
        links: [{ url: 'https://youtu.be/abc', label: 'youtu.be', kind: 'video' }],
        visibility: 'school',
        authorDisplay: 'pseudonym',
        reviewerId: 'teacher',
      },
      version: '2026-12-16T07:00:00.123456+00:00',
      status: 'needs_revision',
      hasCover: true,
      signature: { pseudonym: 'Star-9' },
      round: 3,
      final: false,
    })
    expect(found!.files.map(({ name, sizeBytes }) => [name, sizeBytes])).toEqual([
      ['Отчёт 1.pdf', 1_887_437],
      ['Отчёт 2.pdf', 40_960],
    ])
    expect(JSON.stringify(found)).not.toContain('-path')
  })

  it('takes the texts and their version from one read: a teammate may save between two of them', async () => {
    const now = { title: 'Качество воды в Есиле', body: null, updated_at: '2026-12-16T07:00:01+00:00' }
    expect(await form(masked({ is_mine: true, status: 'draft' }), now)).toMatchObject({
      values: { title: 'Качество воды в Есиле', description: 'Коротко' },
      version: '2026-12-16T07:00:01+00:00',
    })
  })

  it('leaves the signature to the author when a teammate writes', async () => {
    const teams = { id: 'team', name: 'Smart Astana', owner_id: 'friend', team_members: [] }
    const found = await form(masked({ is_mine: true, status: 'draft' }), { author_id: 'friend', teams })
    expect(found).toMatchObject({ signature: null, team: { id: 'team', name: 'Smart Astana' } })
    expect(JSON.stringify(found)).not.toContain('friend')
  })

  it('brings what the teacher has said last, and the name on the work', async () => {
    const reviews = [review(18, { decision: 'needs_revision', comment: 'Нет раздела о целях.' })]
    const found = await form(masked({ is_mine: true, status: 'needs_revision', author_label: 'Star-9', reviews }))
    expect(found).toMatchObject({
      author: 'Star-9',
      feedback: { decision: 'needs_revision', reviewer: 'Гульнара С.', comment: 'Нет раздела о целях.' },
    })
    expect(await form(masked({ is_mine: true, reviews: null }))).toMatchObject({ feedback: null })
  })

  it('forgets a teacher who is no choice any more, and keeps a subject of its own', async () => {
    const found = await form(masked({ is_mine: true }), { reviewer_id: 'who has left', subject: 'Робототехника' })
    expect(found!.values).toMatchObject({ reviewerId: null, subject: 'Робототехника' })
  })

  it('knows what was handed in to a hackathon', async () => {
    const rest = { hackathon_submissions: { data: [{ team_id: 'team', work_id: id }] } }
    const found = await form(masked({ is_mine: true }), { hackathons: hackathon() }, { rest })
    expect(found?.hackathon).toEqual({ id: 'hack', title: 'BINOM Hack' })
    expect(found?.final).toBe(true)
  })

  it('knows where a team hands its work in while the hackathon runs', async () => {
    const teams = { id: 'team', name: 'Smart Astana', owner_id: 'friend', team_members: [] }
    const rest = { hackathon_submissions: { data: [] } }
    const at = async (change: object) => (await form(masked({ is_mine: true, status: 'draft' }), change, { rest }))!
    expect((await at({ teams, hackathons: hackathon() })).handInAt).toBe('hack')
    expect((await at({ teams, hackathons: hackathon({ status: 'judging' }) })).handInAt).toBeNull()
    expect((await at({ hackathons: hackathon() })).handInAt).toBeNull() // nobody has a team yet
  })

  it('is closed for everybody else, also for those who may read the row', async () => {
    expect(await form(null)).toBeNull()
    expect(await form(masked(), {}, { viewer: teacher })).toBeNull()
    expect(await form(masked({ is_mine: true }), {}, { more: { works: { data: null } } })).toBeNull()
  })

  it.each(['profile_private', 'work_files', 'profiles', 'works'])('throws when %s fails', async (table) => {
    await expect(
      form(masked({ is_mine: true }), {}, { more: { [table]: refused('timeout', '57014') } }),
    ).rejects.toThrow('57014')
  })
  it('throws when the hackathon fails', async () => {
    tables({ ...answers, hackathons: refused('timeout', '57014') })
    await expect(getWorkForm(student, { hackathonId: 'hack' }, 'ru')).rejects.toThrow('57014')
  })
})
