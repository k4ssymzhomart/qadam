import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SearchGroup } from '@/features/search/types'
import { mockDb, refused } from '../teams/mock-db'

// The search over everything (P5-S14, docs/03 §15.1): which sections are asked for whom, what a row says and where it leads.
const id = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const nobody = { isStaff: false, isCommittee: false, isAdmin: false }
const student = { ...nobody, id: id(1), role: 'student' }
const teacher = { ...nobody, id: id(2), role: 'teacher', isStaff: true }
const newTeacher = { ...nobody, id: id(3), role: 'teacher' }
const committee = { ...nobody, id: id(4), role: 'committee', isCommittee: true }
const revoked = { ...nobody, id: id(5), role: 'committee' }
const admin = { ...nobody, id: id(6), role: 'admin', isAdmin: true }
let viewer: object = student

const db = mockDb()
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { searchAll } = await import('@/features/search/actions')

/** A row of `global_search` */
const row = (section: string, n: number, change: object = {}) => ({
  section,
  id: id(n),
  title: `Название ${n}`,
  subtitle: '',
  url: null,
  rank: 0.5,
  ...change,
})
const answers = (...rows: object[]) => db.rpc.mockReturnValue({ data: rows })
const asked = () => db.rpc.mock.calls.map(([, args]) => args as { p_query: string; p_sections: string[] })
const groupsOf = (result: Awaited<ReturnType<typeof searchAll>>): SearchGroup[] => {
  if (!result.ok) throw new Error(result.error.key)
  return result.data
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
  viewer = student
})

describe('searchAll', () => {
  const all = ['initiatives', 'works', 'hackathons', 'teams']

  it.each([
    { name: 'a student', who: student, sections: all },
    { name: 'a committee whose seat was revoked', who: revoked, sections: all },
    { name: 'a teacher who waits for the school', who: newTeacher, sections: all },
    { name: 'a teacher', who: teacher, sections: [...all, 'profiles'] },
    { name: 'a committee', who: committee, sections: [...all, 'profiles'] },
    { name: 'the admin', who: admin, sections: [...all, 'profiles'] },
  ])('asks for $name only what they may find', async ({ who, sections }) => {
    viewer = who
    answers()
    expect(await searchAll({ q: '  Есиль ', section: 'all' })).toEqual({ ok: true, data: [] })
    expect(db.rpc.mock.calls).toEqual([['global_search', { p_query: 'Есиль', p_sections: sections, p_limit: 10 }]])
  })

  it('does not even ask when a student looks for people', async () => {
    expect(await searchAll({ q: 'Тимур', section: 'profiles' })).toEqual({ ok: true, data: [] })
    expect(asked()).toEqual([])
  })

  it('asks for one section under its chip', async () => {
    viewer = teacher
    answers(row('profiles', 7, { title: 'Тимур К.', subtitle: '10 · лидерство python' }))
    expect(groupsOf(await searchAll({ q: 'Тимур', section: 'profiles' }))).toEqual([
      {
        section: 'profiles',
        hits: [{ id: id(7), title: 'Тимур К.', subtitle: '10 класс · лидерство python', href: null }],
      },
    ])
    expect(asked()).toMatchObject([{ p_sections: ['profiles'] }])
  })

  it('keeps the order of the database, in the sections and between them', async () => {
    answers(row('initiatives', 3), row('initiatives', 1), row('works', 2), row('teams', 9), row('teams', 8))
    const groups = groupsOf(await searchAll({ q: 'вода', section: 'all' }))
    expect(groups.map(({ section, hits }) => [section, hits.map((hit) => hit.id)])).toEqual([
      ['initiatives', [id(3), id(1)]],
      ['works', [id(2)]],
      ['teams', [id(9), id(8)]],
    ])
  })

  it('leaves out what was not asked for, whatever comes back', async () => {
    answers(row('works', 2), row('profiles', 7, { title: 'Тимур К.' }), row('secrets', 1))
    expect(groupsOf(await searchAll({ q: 'Тимур', section: 'all' })).map(({ section }) => section)).toEqual(['works'])
  })

  it('leads everybody to a screen they can open', async () => {
    const found = [
      row('initiatives', 1, { url: `/volunteer/${id(1)}` }),
      row('works', 2, { url: `/projects/${id(2)}` }),
      row('hackathons', 3, { url: `/hackathons/${id(3)}` }),
      row('profiles', 7, { url: `/committee/students/${id(7)}` }),
    ]
    const hrefs = async (who: object) => {
      viewer = who
      answers(...found)
      return groupsOf(await searchAll({ q: 'вода', section: 'all' })).map(({ hits }) => hits[0]!.href)
    }
    const showcase = [`/explore/initiatives/${id(1)}`, `/explore/works/${id(2)}`, `/hackathons/${id(3)}`]
    expect(await hrefs(student)).toEqual([`/volunteer/${id(1)}`, `/projects/${id(2)}`, `/hackathons/${id(3)}`])
    expect(await hrefs(teacher)).toEqual([
      `/teacher/initiatives/${id(1)}`,
      `/teacher/reviews/${id(2)}`,
      `/hackathons/${id(3)}`,
      null,
    ])
    expect(await hrefs(committee)).toEqual([...showcase, `/committee/students/${id(7)}`])
    // They have no staff screens yet, and what they find is public
    expect(await hrefs(newTeacher)).toEqual(showcase)
  })

  it('gives the admin a link only to what the showcase opens', async () => {
    viewer = admin
    answers(
      row('initiatives', 1),
      row('initiatives', 2),
      row('works', 3),
      row('works', 4),
      row('hackathons', 5),
      row('teams', 6),
    )
    db.answer.mockImplementation(({ table }) => ({ data: [{ id: table === 'works' ? id(3) : id(2) }] }))
    const hits = groupsOf(await searchAll({ q: 'вода', section: 'all' })).flatMap((group) => group.hits)
    expect(hits.map((hit) => hit.href)).toEqual([
      null, // a draft, or an action for one school
      `/explore/initiatives/${id(2)}`,
      `/explore/works/${id(3)}`,
      null,
      `/hackathons/${id(5)}`,
      null,
    ])
    expect(db.queries.map(({ table, filters }) => [table, filters])).toEqual([
      ['initiatives', { id: [id(1), id(2)], status: ['published', 'completed'], visibility: 'public' }],
      ['works', { id: [id(3), id(4)], status: 'reviewed', visibility: 'public', is_hidden: false, public_hold: false }],
    ])
  })

  it('says of a person the grade and what they can do, of a colleague the post, of nobody an empty line', async () => {
    viewer = teacher
    answers(
      row('profiles', 1, { subtitle: '10 · python дизайн' }),
      row('profiles', 2, { subtitle: '7 · ' }),
      row('profiles', 3, { subtitle: 'Учитель биологии' }),
      row('profiles', 4),
      row('works', 5, { subtitle: ' ' }),
      row('teams', 6, { subtitle: '10 · и ещё один' }),
    )
    const subtitles = groupsOf(await searchAll({ q: 'ан', section: 'all' })).map(({ hits }) =>
      hits.map((hit) => hit.subtitle),
    )
    expect(subtitles).toEqual([
      ['10 класс · python дизайн', '7 класс', 'Учитель биологии', null],
      [null],
      ['10 · и ещё один'], // the words of a team stay as they are
    ])
  })

  it.each([{ q: ' а ', section: 'all' }, { q: 'вода', section: 'users' }, null])('refuses %j', async (input) => {
    expect(await searchAll(input)).toMatchObject({ ok: false })
    expect(asked()).toEqual([])
  })

  it('logs the code of a failure and never the words', async () => {
    db.rpc.mockReturnValue(refused('syntax error near «Аружан»', '42601'))
    expect(await searchAll({ q: 'Аружан', section: 'all' })).toEqual({ ok: false, error: { key: 'errors.generic' } })
    expect(console.error).toHaveBeenCalledExactlyOnceWith({ scope: 'search.all', code: '42601' })
  })
})
