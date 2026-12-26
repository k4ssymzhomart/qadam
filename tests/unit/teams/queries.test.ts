import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { mockDb, type Answer, type Query } from './mock-db'

// What the team screens read (P4 §6): who counts as open, how many places are left, and what only the leads see.
const db = mockDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { getTeamCallsForMe, getTeamPage, getTeamsFeed } = await import('@/features/teams/queries')

const me = 'me'
const viewer = { id: me, schoolId: 'school', isStudentMember: true } as Viewer
const now = new Date('2026-12-10T07:00:00Z')
const database = (answers: Record<string, Answer | ((query: Query) => Answer)>) =>
  db.answer.mockImplementation((query) => {
    const found = answers[query.table]
    return typeof found === 'function' ? found(query) : found
  })

const role = (title: string, slots = 1, filled_count = 0, is_open = true, sort_order = 0) => ({
  title,
  slots,
  filled_count,
  is_open,
  sort_order,
})
const people = (...ids: string[]) => ids.map((user_id) => ({ user_id }))
const registered = (status: string, max_team_size = 5) => ({ hackathons: { status, max_team_size } })
const call = (id: string, change: object = {}) => ({
  id,
  name: `Команда ${id}`,
  is_recruiting: true,
  team_roles: [role('designer')],
  team_members: people('lead'),
  hackathon_teams: null,
  ...change,
})

beforeEach(() => {
  vi.resetAllMocks()
  db.queries.length = 0
})

/** The feed asks twice: for my teams (`me.user_id`), and for the recruiting ones of the school. */
const feed = async (open: object[], mine: object[] = [], applied: string[] = []) => {
  database({
    teams: (q) => ({ data: 'me.user_id' in q.filters ? mine : open }),
    team_applications: { data: applied.map((team_id) => ({ team_id })) },
  })
  return getTeamsFeed(viewer)
}

describe('getTeamsFeed', () => {
  it('shows a call with its open places, in the order of the roles', async () => {
    const { open } = await feed([
      call('a', {
        team_roles: [role('Инженер 3D', 3, 1, true, 2), role('editor', 1, 0, false, 1), role('designer', 1, 1)],
        team_members: people('lead', 'x', 'y'),
      }),
    ])
    expect(open).toEqual([
      {
        id: 'a',
        href: '/teams/a',
        name: 'Команда a',
        roles: [{ title: 'Инженер 3D', places: 2 }],
        members: 3,
        max: 5,
        state: 'open',
      },
    ])
    expect(db.queries.find((q) => q.table === 'teams' && !('me.user_id' in q.filters))!.filters).toEqual({
      school_id: 'school',
      is_recruiting: true,
    })
  })

  it('counts the maximum of the hackathon, or everybody who can still come, at most eight', async () => {
    const wants = { team_roles: [role('a', 3), role('b', 3), role('c', 3)], team_members: people('lead', 'x') }
    const { open } = await feed([
      call('a'),
      call('b', wants),
      call('c', { ...wants, hackathon_teams: registered('registration_open', 4) }),
    ])
    expect(open.map((item) => [item.id, item.max])).toEqual([
      ['a', 2],
      ['b', 8],
      ['c', 4],
    ])
  })

  it('says how I stand to each team; complete ones come last, mine come apart', async () => {
    const { mine, open } = await feed(
      [
        call('full', { team_roles: [role('designer', 1, 1)] }),
        call('eight', { team_members: people('1', '2', '3', '4', '5', '6', '7', '8') }),
        call('applied'),
        call('anybody', { team_roles: [] }),
        call('mine', { team_members: people(me) }),
      ],
      [call('mine', { team_members: people('lead', me), is_recruiting: false })],
      ['applied'],
    )
    expect(open.map((item) => [item.id, item.state])).toEqual([
      ['applied', 'applied'],
      ['anybody', 'open'],
      ['full', 'closed'],
      ['eight', 'closed'],
    ])
    expect(mine.map((item) => [item.id, item.state])).toEqual([['mine', 'member']])
  })

  it('leaves out teams whose hackathon has begun', async () => {
    const at = (status: string) => call(status, { hackathon_teams: registered(status) })
    const { open } = await feed(['announced', 'registration_open', 'in_progress', 'judging', 'finished'].map(at))
    expect(open.map((item) => item.id)).toEqual(['announced', 'registration_open'])
  })

  it('has nothing to offer without a school', async () => {
    database({ teams: { data: [] } })
    expect(await getTeamsFeed({ ...viewer, schoolId: null })).toEqual({ mine: [], open: [] })
    expect(db.queries).toHaveLength(1)
  })

  it('fails loudly, without the words of the database', async () => {
    database({
      teams: { error: { code: '42501', message: 'permission denied for Аружан' } },
      team_applications: { data: [] },
    })
    await expect(getTeamsFeed(viewer)).rejects.toThrow(/^teams\.(mine|open): 42501$/)
  })
})

describe('getTeamCallsForMe', () => {
  it('puts the calls that need my skills first and offers only what I can answer', async () => {
    database({
      teams: {
        data: [
          call('speaker', { team_roles: [role('speaker')] }),
          call('applied', { team_roles: [role('designer')] }),
          call('full', { team_roles: [role('designer', 1, 1)] }),
          call('designer', { team_roles: [role('designer')] }),
          call('editor', { team_roles: [role('editor')] }),
        ],
      },
      team_applications: { data: [{ team_id: 'applied' }] },
      profiles: { data: { skills: ['Figma'] } },
    })
    expect((await getTeamCallsForMe(viewer, 2)).map((item) => item.id)).toEqual(['designer', 'speaker'])
  })
})

describe('getTeamPage', () => {
  const profile = (display_name: string, grade = 10) => ({ display_name, grade, avatar_preset: null })
  const member = (user_id: string, joined: string, change: object = {}) => ({
    user_id,
    is_lead: false,
    role_title: null,
    team_role_id: null,
    joined_at: `2026-12-0${joined}T07:00:00Z`,
    profiles: profile(user_id),
    ...change,
  })
  const team = {
    id: 't',
    name: 'Eco Coders',
    description: 'Считаем пластик',
    owner_id: 'owner',
    is_recruiting: true,
    team_roles: [
      { id: 'r2', description: null, ...role('Инженер 3D', 2, 0, true, 1) },
      { id: 'r1', description: 'Макеты', ...role('designer', 1, 1, false, 0) },
    ],
    team_members: [
      member('early', '1', { role_title: 'Старое имя роли', team_role_id: 'r1' }),
      member('second', '4', { is_lead: true, role_title: 'lead' }),
      member('gone', '3', { profiles: null }),
      member('owner', '2', { is_lead: true, role_title: 'lead' }),
    ],
    hackathon_teams: null as object | null,
    works: [
      { id: 'w1', title: 'Старая', created_at: '2026-12-01T07:00:00Z' },
      { id: 'w2', title: 'Новая', created_at: '2026-12-05T07:00:00Z' },
    ],
  }
  const waiting = [
    {
      id: 'a1',
      message: 'Рисую',
      created_at: '2026-12-10T05:00:00Z',
      team_roles: { title: 'Инженер 3D' },
      profiles: profile('Анна Т.', 9),
    },
    { id: 'a2', message: null, created_at: '2026-12-10T06:00:00Z', team_roles: null, profiles: null },
  ]
  const page = (id: string, change: object = {}, application: object | null = null) => {
    database({
      teams: { data: { ...team, ...change } },
      team_applications: (q) => ('applicant_id' in q.filters ? { data: application, count: 2 } : { data: waiting }),
    })
    return getTeamPage({ ...viewer, id }, 't', 'ru', now)
  }

  it('lists the owner, the leads and the members, and a neutral gap for who is gone', async () => {
    const seen = (await page('early'))!
    expect(seen.members.map((m) => [m.id, m.name, m.roleTitle, m.isLead, m.isOwner, m.isMe, m.grade])).toEqual([
      ['owner', 'owner', null, true, true, false, '10 класс'],
      ['second', 'second', null, true, false, false, '10 класс'],
      ['early', 'early', 'designer', false, false, true, '10 класс'],
      ['gone', null, null, false, false, false, null],
    ])
    expect(seen).toMatchObject({ me: 'member', max: 6, about: 'Считаем пластик', acceptsApplications: true })
    expect(seen.roles).toEqual([
      { id: 'r1', title: 'designer', line: 'Макеты', slots: 1, filled: 1, open: false },
      { id: 'r2', title: 'Инженер 3D', line: null, slots: 2, filled: 0, open: true },
    ])
  })

  it('shows the works to members and the applications to leads only', async () => {
    const seen = async (id: string) => {
      const { me: who, works, applications } = (await page(id))!
      return [who, works.map((w) => w.title), applications.length]
    }
    expect(await seen('owner')).toEqual(['owner', ['Новая', 'Старая'], 2])
    expect(await seen('second')).toEqual(['lead', ['Новая', 'Старая'], 2])
    expect(await seen('early')).toEqual(['member', ['Новая', 'Старая'], 0])
    db.queries.length = 0
    expect(await seen('stranger')).toEqual(['none', [], 0])
    // Nobody else even asks for them.
    expect(db.queries.filter((q) => q.table === 'team_applications').every((q) => 'applicant_id' in q.filters)).toBe(
      true,
    )
  })

  it('reads an application like a person would', async () => {
    expect((await page('owner'))!.applications).toEqual([
      {
        id: 'a1',
        name: 'Анна Т.',
        avatar: null,
        grade: '9 класс',
        roleTitle: 'Инженер 3D',
        message: 'Рисую',
        sentAt: '2 часа назад',
      },
      { id: 'a2', name: null, avatar: null, grade: null, roleTitle: null, message: null, sentAt: '1 час назад' },
    ])
  })

  it('tells me about my own application, but not once I am in', async () => {
    const declined = { id: 'a3', status: 'declined' }
    expect(await page('stranger', {}, declined)).toMatchObject({ application: declined, pendingCount: 2 })
    expect((await page('early', {}, { id: 'a3', status: 'accepted' }))!.application).toBeNull()
  })

  it('takes applications like the database does', async () => {
    const accepts = async (change: object) => (await page('stranger', change))!.acceptsApplications
    const hack = (status: string, max_team_size = 5) => ({
      hackathon_teams: { hackathons: { id: 'h', title: 'Hack', status, max_team_size } },
    })
    expect(await accepts({ is_recruiting: false })).toBe(false)
    expect(await accepts({ team_roles: [team.team_roles[1]] })).toBe(false)
    expect(await accepts({ team_roles: [] })).toBe(true)
    expect(await accepts(hack('registration_open'))).toBe(true)
    expect(await accepts(hack('registration_open', 4))).toBe(false)
    expect(await accepts(hack('in_progress'))).toBe(false)
    expect(await page('stranger', hack('in_progress'))).toMatchObject({
      frozen: true,
      max: 5,
      hackathon: { id: 'h', title: 'Hack', registered: true },
    })
  })

  it('is not there for who may not see it', async () => {
    database({ teams: { data: null } })
    expect(await getTeamPage(viewer, 't', 'ru', now)).toBeNull()
  })
})
