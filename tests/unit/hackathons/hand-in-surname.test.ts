import { beforeEach, expect, it, vi } from 'vitest'
import { mockDb } from '../teams/mock-db'

// Final materials signed with the name of somebody of grades 5–8 (docs/01 §7.5): outsiders do not read it on the page, so
// the server wants to hear that it does not stand in the files either. Everything else about handing in is in actions.test.ts.
const me = '22222222-2222-4222-8222-222222222222'
const mate = '33333333-3333-4333-8333-333333333333'
const place = {
  hackathonId: '40000000-0000-4000-a000-000000000001',
  teamId: '30000000-0000-4000-a000-000000000001',
  workId: '50000000-0000-4000-a000-000000000001',
}
const version = '2026-12-10T04:59:00.123456+00:00'

const db = mockDb()
vi.mock('next/server', () => ({ after: () => {} }))
vi.mock('next/cache', () => ({ refresh: () => {} }))
vi.mock('next/navigation', () => ({ redirect: () => {} }))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/features/analytics/track', () => ({ track: async () => {} }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: () => {} }))
vi.mock('@/features/works/queries', () => ({ getWorkForm: async () => null }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => ({ id: me, role: 'student', grade: 10 }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { submitFinalMaterials } = await import('@/features/hackathons/actions')

const team = {
  hackathons: {
    title: 'BINOM Hack',
    status: 'in_progress',
    submission_deadline: null,
    ends_at: '2026-12-21T13:00:00+00:00',
  },
  teams: {
    name: 'Eco Coders',
    owner_id: me,
    team_members: [
      { user_id: me, is_lead: true },
      { user_id: mate, is_lead: false },
    ],
  },
}
const work = {
  author_id: mate,
  status: 'draft',
  updated_at: version,
  body: 'я'.repeat(100),
  links: [],
  visibility: 'public',
  author_display: 'name',
  public_author_label: null as string | null,
  work_files: [{ id: 'f' }],
}
/** The lead of grade 10 sends what a teammate has begun */
const send = (change: Partial<typeof work>, noSurnameConfirmed = false) => {
  db.answer.mockImplementation(({ table }) => ({
    data: { hackathon_teams: team, works: { ...work, ...change } }[table as 'works'],
  }))
  return submitFinalMaterials({ ...place, version, noSurnameConfirmed })
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-20T05:00:00Z'), toFake: ['Date'] })
  db.rpc.mockReset().mockImplementation((name) => (name === 'hackathon_submissions' ? { data: [] } : undefined))
})

it('asks about the files when outsiders are not to read the name of the author', async () => {
  const error = (key: string) => ({ ok: false, error: { key: `projects.builder.${key}`, field: 'noSurname' } })
  expect(await send({ author_id: me })).toMatchObject(error('noSurnameRequired'))
  expect(await send({})).toMatchObject(error('noSurnameAuthorRequired'))
  expect(db.rpc).not.toHaveBeenCalledWith('submit_work', expect.anything())
  expect(await send({}, true)).toMatchObject({ ok: true })
})

it.each([
  ['the school may read it', { visibility: 'school' }],
  ['everybody may read it', { public_author_label: 'Дана О.' }],
])('asks nothing when %s', async (_, change) => {
  expect(await send(change)).toMatchObject({ ok: true })
})
