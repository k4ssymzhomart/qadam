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

/** The teams of the school as the database gives them out: mine (`me`), those with my application (`asked`), or those that recruit */
const school = (teams: ReturnType<typeof call>[], mine: object[], applied: string[]) => ({
  teams: ({ filters }: Query) => ({
    data:
      'me.user_id' in filters
        ? mine
        : teams.filter((team) => ('asked.applicant_id' in filters ? applied.includes(team.id) : team.is_recruiting)),
  }),
})
const feed = async (teams: ReturnType<typeof call>[], mine: object[] = [], applied: string[] = []) => {
  database(school(teams, mine, applied))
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
    const hack = { hackathon_teams: registered('registration_open', 4) }
    const closed = { ...wants, team_members: people('lead', me), is_recruiting: false }
    const { open, mine } = await feed(
      [
        call('a'),
        call('b', wants),
        call('c', { ...wants, ...hack }),
        call('anybody', { team_roles: [], team_members: people('lead', 'x') }),
      ],
      [call('closed', closed), call('closed in time', { ...closed, ...hack })],
    )
    expect([...open, ...mine].map((item) => [item.id, item.max])).toEqual([
      ['a', 2],
      ['b', 8],
      ['c', 4],
      ['anybody', 8],
      ['closed', 2],
      ['closed in time', 4],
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

  it('my own team looks for people only while it takes them, and names no places after that', async () => {
    const team_members = people('lead', me)
    const { mine } = await feed(
      [],
      [
        call('looks', { team_members }),
        call('looks for anybody', { team_members, team_roles: [] }),
        call('closed', { team_members, is_recruiting: false }),
        call('complete', { team_members, team_roles: [role('designer', 1, 1)] }),
        call('hackathon has begun', { team_members, hackathon_teams: registered('in_progress') }),
      ],
    )
    expect(mine.map((item) => [item.id, item.state, item.looking ?? true, item.roles.length])).toEqual([
      ['looks', 'member', true, 1],
      ['looks for anybody', 'member', true, 0],
      ['closed', 'member', false, 0],
      ['complete', 'member', false, 0],
      ['hackathon has begun', 'member', false, 0],
    ])
  })

  it('leaves out teams whose hackathon has begun', async () => {
    const at = (status: string) => call(status, { hackathon_teams: registered(status) })
    const { open } = await feed(['announced', 'registration_open', 'in_progress', 'judging', 'finished'].map(at))
    expect(open.map((item) => item.id)).toEqual(['announced', 'registration_open'])
  })

  // Five of them are the limit, and nothing but the lead or the student ends one: it has to be found to be withdrawn
  it('begins with the teams that have my application, also those that take nobody any more', async () => {
    const { open } = await feed(
      [
        call('open'),
        call('call closed', { is_recruiting: false }),
        call('hackathon has begun', { hackathon_teams: registered('in_progress') }),
        call('closed, not mine to see', { is_recruiting: false }),
        call('begun, not mine to see', { hackathon_teams: registered('in_progress') }),
        call('waiting'),
      ],
      [],
      ['call closed', 'hackathon has begun', 'waiting'],
    )
    expect(open.map((item) => [item.id, item.state, item.looking ?? true, item.roles.length])).toEqual([
      ['call closed', 'applied', false, 0],
      ['hackathon has begun', 'applied', false, 0],
      ['waiting', 'applied', true, 1],
      ['open', 'open', true, 1],
    ])
    expect(db.queries.find((q) => 'asked.applicant_id' in q.filters)!.filters).toEqual({
      'asked.applicant_id': me,
      'asked.status': 'pending',
    })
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
    const teams = [
      call('speaker', { team_roles: [role('speaker')] }),
      call('applied', { team_roles: [role('designer')] }),
      call('applied and closed', { team_roles: [role('designer')], is_recruiting: false }),
      call('full', { team_roles: [role('designer', 1, 1)] }),
      call('designer', { team_roles: [role('designer')] }),
      call('editor', { team_roles: [role('editor')] }),
    ]
    database({
      ...school(teams, [], ['applied', 'applied and closed']),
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
    created_at: '2026-12-01T07:00:00Z',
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
      team_roles: { title: 'Инженер 3D', slots: 2, filled_count: 1 },
      profiles: profile('Анна Т.', 9),
    },
    { id: 'a2', message: null, created_at: '2026-12-10T06:00:00Z', team_roles: null, profiles: null },
    {
      id: 'a3',
      message: null,
      created_at: '2026-12-10T06:30:00Z',
      team_roles: { title: 'designer', slots: 1, filled_count: 1 },
      profiles: profile('Олжас Т.', 11),
    },
  ]
  /** A row of `school_works`: the function names the team only for works signed by name */
  const shown = (id: string, reviewed_at: string, team_id: string | null = null) => ({
    id,
    title: `Работа ${id}`,
    team_id,
    reviewed_at,
    author_id: 'author',
    cover_path: 'covers/1.webp',
  })
  const page = (id: string, change: object = {}, application: object | null = null) => {
    db.rpc.mockImplementation(() => ({ data: school.splice(0, 60) }))
    database({
      teams: { data: { ...team, ...change } },
      team_applications: (q) => ('applicant_id' in q.filters ? { data: application, count: 2 } : { data: waiting }),
    })
    return getTeamPage({ ...viewer, id }, 't', 'ru', now)
  }

  const school: ReturnType<typeof shown>[] = []
  beforeEach(() => void school.splice(0))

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
    expect(await seen('owner')).toEqual(['owner', ['Новая', 'Старая'], 3])
    expect(await seen('second')).toEqual(['lead', ['Новая', 'Старая'], 3])
    expect(await seen('early')).toEqual(['member', ['Новая', 'Старая'], 0])
    expect(db.rpc).not.toHaveBeenCalled()
    db.queries.length = 0
    expect(await seen('stranger')).toEqual(['none', [], 0])
    // Nobody else even asks for them.
    expect(db.queries.filter((q) => q.table === 'team_applications').every((q) => 'applicant_id' in q.filters)).toBe(
      true,
    )
  })

  it('names to others only the works that the whole school may see', async () => {
    const titles = async () => (await page('stranger'))!.works
    school.push(shown('1', '2026-12-09T07:00:00Z'), shown('2', '2026-12-08T07:00:00Z', 't'), shown('3', '', 'other'))
    expect(await titles()).toEqual([{ id: '2', title: 'Работа 2' }]) // no author, no path
    expect(db.rpc.mock.calls).toEqual([['school_works', { p_limit: 60, p_offset: 0 }]])
  })

  it('stops looking for them where the works are older than the team', async () => {
    const day = (n: number) => `2026-${n > 30 ? '11' : '12'}-${String(n > 30 ? n - 30 : n).padStart(2, '0')}T07:00:00Z`
    const full = (at: string, last: string) => [
      ...Array.from({ length: 59 }, (_, i) => shown(`${at}-${i}`, at)),
      shown(`last-${last}`, last, 't'),
    ]
    school.push(...full(day(9), day(1)), ...full(day(1), day(40)), ...full(day(40), day(35)))
    expect((await page('stranger'))!.works.map((work) => work.id)).toEqual([`last-${day(1)}`, `last-${day(40)}`])
    expect(db.rpc.mock.calls.map(([, args]) => args)).toEqual([
      { p_limit: 60, p_offset: 0 },
      { p_limit: 60, p_offset: 60 },
    ])
  })

  it('reads an application like a person would', async () => {
    expect((await page('owner'))!.applications).toEqual([
      {
        id: 'a1',
        name: 'Анна Т.',
        avatar: null,
        grade: '9 класс',
        roleTitle: 'Инженер 3D',
        blocked: null,
        message: 'Рисую',
        sentAt: '2 часа назад',
      },
      {
        id: 'a2',
        name: null,
        avatar: null,
        grade: null,
        roleTitle: null,
        blocked: 'application_not_found', // the school no longer confirms this account
        message: null,
        sentAt: '1 час назад',
      },
      // Somebody else has got the only place meanwhile
      expect.objectContaining({ id: 'a3', roleTitle: 'designer', blocked: 'role_full' }),
    ])
    const full = { hackathon_teams: { hackathons: { id: 'h', status: 'registration_open', max_team_size: 2 } } }
    const blocked = (await page('owner', full))!.applications.map((item) => item.blocked)
    expect(blocked).toEqual(['team_full', 'application_not_found', 'team_full'])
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
