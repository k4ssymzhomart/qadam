import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { mockDb } from '../teams/mock-db'

// What `getWorkForm` says about the person who has the form open, next to the work itself (queries.test.ts).
const db = mockDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))
const { getWorkForm } = await import('@/features/works/queries')

const id = '50000000-0000-4000-a000-000000000001'
const me = (grade: number | null) =>
  ({ id: 'me', role: 'student', displayName: 'Аружан С.', schoolId: 'school', grade, isStudentMember: true }) as Viewer
const row = {
  author_id: 'me',
  reviewer_id: null,
  revision_count: 0,
  type: 'project',
  title: 'Качество воды',
  body: null,
  summary: null,
  subject: null,
  tags: [],
  links: [],
  visibility: 'public',
  author_display: 'name',
  public_author_label: null as string | null,
  updated_at: 'v1',
  hackathons: null,
  teams: null as object | null,
}
const form = (viewer: Viewer, change: Partial<typeof row> | null = {}) => {
  const work = { id, status: 'draft', is_mine: true, files: [], links: [], cover_path: null, reviews: [] }
  db.rpc.mockImplementation((name) => (name === 'get_work' ? { data: work } : { data: [] }))
  db.answer.mockImplementation(({ table }) => {
    if (table === 'works') return { data: { ...row, ...change } }
    return { data: table === 'profile_private' ? { pseudonym: 'Star-9', author_display_default: 'name' } : [] }
  })
  return getWorkForm(viewer, change ? { id } : {}, 'ru')
}
const NEW = null
/** A work that a friend has begun, with these people in its team */
const theirs = (...members: string[]) => ({
  author_id: 'friend',
  teams: { id: 'team', name: 'Эко', owner_id: 'friend', team_members: members.map((user_id) => ({ user_id })) },
})

beforeEach(() => void (db.queries.length = 0))

it('names the person whose device keeps what is typed, and nobody else', async () => {
  for (const change of [NEW, {}, theirs('friend', 'me')]) expect((await form(me(10), change))!.viewerId).toBe('me')
  expect(JSON.stringify(await form(me(10), theirs('friend', 'me')))).not.toContain('friend')
})

it.each<[string, Partial<typeof row> | null, boolean]>([
  ['a new work', NEW, false],
  ['a work without a team', {}, false],
  ['a team that nobody has joined yet', { teams: theirs('me').teams }, false],
  ['a team with others', { teams: theirs('me', 'friend').teams }, true],
  ['the work of a teammate', theirs('friend', 'me'), true],
])('says whether somebody else may add files while the page is open: %s', async (_, change, withOthers) => {
  expect((await form(me(10), change))!.withOthers).toBe(withOthers)
})

describe('whether outsiders never read the name of the author (docs/01 §7.5)', () => {
  it.each([
    [5, true],
    [8, true],
    [null, true],
    [9, false],
    [11, false],
  ])('my own work in grade %s: %s, whatever the signature is now', async (grade, young) => {
    for (const change of [NEW, { author_display: 'name' }, { author_display: 'pseudonym' }])
      expect((await form(me(grade), change))!.young).toBe(young)
  })

  it('the work of a teammate says it itself: the page learns no grade', async () => {
    expect(await form(me(11), theirs())).toMatchObject({ young: true, signature: null })
    expect(await form(me(6), { ...theirs(), public_author_label: 'Дана О.' })).toMatchObject({ young: false })
  })
})
