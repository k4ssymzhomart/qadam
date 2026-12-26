import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockDb, refused, type Answer, type Query } from './mock-db'

// The Server Actions of the teams (P4 §5.5): what is written and in which order, what a second tap finds, what is counted.
const me = '22222222-2222-4222-8222-222222222222'
const other = '33333333-3333-4333-8333-333333333333'
const team = '30000000-0000-4000-a000-000000000001'
const oldTeam = '30000000-0000-4000-a000-000000000009'
const role = '31000000-0000-4000-a000-000000000001'
const role2 = '31000000-0000-4000-a000-000000000002'
const role3 = '31000000-0000-4000-a000-000000000003'
const work = '50000000-0000-4000-a000-000000000001'
const application = '32000000-0000-4000-a000-000000000001'
const viewer = { id: me, role: 'student', schoolId: 's', grade: 9, locale: 'ru', isStudentMember: true }

const db = mockDb()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()

vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))

const a = await import('@/features/teams/actions')

/** Answers by table and operation, e.g. `{ 'teams insert': { data: … } }` */
const database = (answers: Record<string, Answer | ((query: Query) => Answer)>) =>
  db.answer.mockImplementation((query) => {
    const found = answers[`${query.table} ${query.op}`]
    return typeof found === 'function' ? found(query) : found
  })
const written = () => db.writes().map(({ op, table }) => `${op} ${table}`)
const errorOf = (result: unknown) => (result as { error?: { key: string; field?: string } }).error
const counted = () => track.mock.calls.map(([event, props]) => [event, props])

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date('2026-12-10T05:00:00Z'), toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
})

describe('createTeamCall', () => {
  const call = {
    name: 'Eco Coders',
    about: 'Считаем пластик',
    roles: [
      { preset: 'designer', slots: 1 },
      { title: 'Инженер 3D', slots: 2, line: 'Корпус' },
    ],
    context: 'work',
  }
  const rows = [
    { title: 'designer', description: null, slots: 1, sort_order: 0 },
    { title: 'Инженер 3D', description: 'Корпус', slots: 2, sort_order: 1 },
  ]
  const mine = { author_id: me, status: 'draft', author_display: 'pseudonym', team_id: null }
  const fresh = {
    'teams select': { data: [] },
    'teams insert': { data: { id: team } },
    'works select': { data: mine },
    'works update': { data: [{ id: work }] },
  }

  it('makes the team, its roles and the link to the work, counts it once and leads there', async () => {
    database(fresh)
    await expect(a.createTeamCall({ ...call, workId: work })).rejects.toThrow(`REDIRECT /teams/${team}`)
    expect(db.writes()).toMatchObject([
      { table: 'teams', values: { name: 'Eco Coders', description: 'Считаем пластик', visibility: 'school' } },
      { table: 'team_roles', values: rows.map((row) => ({ ...row, team_id: team })) },
      { table: 'works', op: 'update', values: { team_id: team }, filters: { id: work, team_id: null } },
    ])
    // Whose team it is comes from the trigger, never from here.
    for (const column of ['owner_id', 'school_id']) expect(db.writes()[0]!.values).not.toHaveProperty(column)
    expect(counted()).toEqual([['team_call_opened', { context: 'work', roles_count: 2 }]])
    expect(refresh).toHaveBeenCalledOnce() // the list behind it was read without the team
  })

  it('answers with the id when the builder goes on by itself', async () => {
    database(fresh)
    expect(await a.createTeamCall({ ...call, stay: true })).toEqual({ ok: true, data: { id: team } })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('leaves nothing behind when the roles or the link fail', async () => {
    database({ ...fresh, 'team_roles insert': refused('role title', '23514') })
    expect(errorOf(await a.createTeamCall(call))).toMatchObject({ key: 'errors.invalid_input' })
    expect(written()).toEqual(['insert teams', 'insert team_roles', 'delete teams'])
    expect(db.writes()[2]!.filters).toEqual({ id: team })

    db.queries.length = 0
    // Sent for review in another tab: RLS answers with no row.
    database({ ...fresh, 'works update': { data: [] } })
    expect(errorOf(await a.createTeamCall({ ...call, workId: work }))).toMatchObject({ key: 'errors.forbidden' })
    expect(written()).toEqual(['insert teams', 'insert team_roles', 'update works', 'delete teams'])
    expect(track).not.toHaveBeenCalled()
  })

  it('finds the team of a first tap whose answer was lost', async () => {
    database({ ...fresh, 'teams select': { data: [{ id: oldTeam, team_roles: rows.toReversed(), works: [] }] } })
    await expect(a.createTeamCall(call)).rejects.toThrow(`REDIRECT /teams/${oldTeam}`)
    expect(db.queries[0]!.filters).toEqual({
      owner_id: me,
      name: 'Eco Coders',
      'created_at>': '2026-12-10T04:50:00.000Z',
    })
    expect(written()).toEqual([])
    expect(track).not.toHaveBeenCalled()
  })

  it('finishes a team that was left without its roles, and keeps it when that fails again', async () => {
    const half = { ...fresh, 'teams select': { data: [{ id: oldTeam, team_roles: [], works: [] }] } }
    database(half)
    await expect(a.createTeamCall(call)).rejects.toThrow(`REDIRECT /teams/${oldTeam}`)
    expect(written()).toEqual(['insert team_roles'])
    expect(track).toHaveBeenCalledOnce()

    db.queries.length = 0
    database({ ...half, 'team_roles insert': refused('x', '08006') })
    expect(errorOf(await a.createTeamCall(call))).toMatchObject({ key: 'errors.generic' })
    expect(written()).toEqual(['insert team_roles'])
  })

  it('makes a new team when the earlier one looks for other people or belongs to a work', async () => {
    const others = [
      { id: oldTeam, team_roles: rows.slice(0, 1), works: [] },
      { id: oldTeam, team_roles: rows, works: [{ id: work }] },
    ]
    database({ ...fresh, 'teams select': { data: others } })
    await expect(a.createTeamCall(call)).rejects.toThrow(`REDIRECT /teams/${team}`)
  })

  it('leads to the team that the work already has', async () => {
    database({ ...fresh, 'works select': { data: { ...mine, team_id: oldTeam } } })
    await expect(a.createTeamCall({ ...call, workId: work })).rejects.toThrow(`REDIRECT /teams/${oldTeam}`)
    expect(written()).toEqual([])
  })

  it('refuses a work that cannot have a team, before anything is written', async () => {
    const refusals = [
      [null, 'errors.forbidden'],
      [{ ...mine, author_id: other }, 'errors.forbidden'],
      [{ ...mine, status: 'submitted' }, 'errors.forbidden'],
      [{ ...mine, author_display: 'anonymous' }, 'projects.builder.anonymousNoTeam'],
    ] as const
    for (const [row, key] of refusals) {
      database({ ...fresh, 'works select': { data: row } })
      expect(errorOf(await a.createTeamCall({ ...call, workId: work }))).toMatchObject({ key })
    }
    expect(written()).toEqual([])
  })

  it('names the field of a wrong form and asks nobody', async () => {
    expect(errorOf(await a.createTeamCall({ ...call, name: 'я', roles: [] }))).toEqual({
      key: 'teams.sheet.errName',
      field: 'name',
      more: [{ key: 'teams.sheet.needRole', field: 'roles' }],
    })
    expect(db.queries).toEqual([])
  })

  it('says what the database refuses', async () => {
    database({ ...fresh, 'teams insert': refused('not_a_verified_member') })
    expect(errorOf(await a.createTeamCall(call))).toMatchObject({ key: 'errors.not_a_verified_member' })
    database({ ...fresh, 'teams insert': refused('row-level security', '42501') })
    expect(errorOf(await a.createTeamCall(call))).toMatchObject({ key: 'errors.forbidden' })
  })
})

describe('updateTeamRoles', () => {
  const stored = {
    owner_id: me,
    team_members: [{ user_id: me, is_lead: true }],
    team_roles: [
      { id: role, title: 'designer', description: null, slots: 2, sort_order: 0, filled_count: 1 },
      { id: role2, title: 'editor', description: null, slots: 1, sort_order: 1, filled_count: 0 },
    ],
  }
  const saved = (row: object = stored) => ({
    'teams select': { data: row },
    'team_roles delete': (q: Query) => ({ data: (q.filters.id as string[]).map((id) => ({ id })) }),
    'team_roles update': (q: Query) => ({ data: [{ id: q.filters.id }] }),
  })
  const designer = { id: role, preset: 'designer', title: '', slots: 2, line: '' }

  it('writes only what has changed, and a changed role looks for people again', async () => {
    database(saved())
    const roles = [designer, { preset: null, title: 'Инженер 3D', slots: 1, line: '' }]
    expect(await a.updateTeamRoles({ teamId: team, roles, removeIds: [role2] })).toEqual({ ok: true, data: undefined })
    expect(db.writes()).toMatchObject([
      { op: 'delete', filters: { team_id: team, id: [role2], filled_count: 0 } },
      { op: 'insert', values: [{ team_id: team, title: 'Инженер 3D', slots: 1, sort_order: 1 }] },
    ])

    db.queries.length = 0
    await a.updateTeamRoles({ teamId: team, roles: [{ ...designer, slots: 3 }], removeIds: [] })
    expect(db.writes()).toMatchObject([
      { op: 'update', values: { slots: 3, is_open: true }, filters: { id: role, team_id: team } },
    ])
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  // The answer to the first press was lost: the sheet still has the new role without an id
  it('finds the role that an earlier press has added, by its title', async () => {
    const added = { id: role3, title: 'developer', description: null, slots: 1, sort_order: 2, filled_count: 0 }
    const after = { ...stored, team_roles: [...stored.team_roles, added] }
    const developer = { preset: 'developer', slots: 1, line: '' }
    const editor = { id: role2, preset: 'editor', title: '', slots: 1, line: '' }
    database(saved(after))
    expect(await a.updateTeamRoles({ teamId: team, roles: [designer, editor, developer] })).toMatchObject({ ok: true })
    expect(written()).toEqual([])

    // Changed before the second press: the same row changes, no second one appears
    await a.updateTeamRoles({ teamId: team, roles: [designer, editor, { ...developer, slots: 2 }] })
    expect(db.writes()).toMatchObject([{ op: 'update', values: { slots: 2 }, filters: { id: role3 } }])

    // Two of one kind, added on purpose, stay two
    db.queries.length = 0
    await a.updateTeamRoles({ teamId: team, roles: [designer, editor, developer, developer] })
    expect(db.writes()).toMatchObject([{ op: 'insert', values: [{ title: 'developer', slots: 1, sort_order: 3 }] }])
  })

  it('counts the roles that another lead has added meanwhile', async () => {
    const theirs = Array.from({ length: 3 }, (_, i) => ({ ...stored.team_roles[1]!, id: `x${i}`, title: `Роль ${i}` }))
    database(saved({ ...stored, team_roles: [...stored.team_roles, ...theirs] }))
    const editor = { id: role2, preset: 'editor', title: '', slots: 1, line: '' }
    const fourth = { preset: 'developer', slots: 1, line: '' }
    expect(await a.updateTeamRoles({ teamId: team, roles: [designer, editor, fourth] })).toMatchObject({ ok: true })
    db.queries.length = 0
    const refused = await a.updateTeamRoles({ teamId: team, roles: [designer, editor, fourth, fourth] })
    expect(errorOf(refused)).toMatchObject({ key: 'teams.sheet.rolesMax', field: 'roles', values: { n: '6' } })
    expect(written()).toEqual([])
  })

  it('keeps the places that are taken', async () => {
    const full = { ...stored, team_roles: [{ ...stored.team_roles[0]!, filled_count: 2 }, stored.team_roles[1]!] }
    database(saved(full))
    const kept = { key: 'teams.slotsBelowFilled', field: 'roles' }
    expect(errorOf(await a.updateTeamRoles({ teamId: team, roles: [{ ...designer, slots: 1 }] }))).toEqual(kept)
    expect(errorOf(await a.updateTeamRoles({ teamId: team, roles: [], removeIds: [role] }))).toEqual(kept)
    expect(written()).toEqual([])
    // Somebody was accepted between the look and the write.
    database({ ...saved(), 'team_roles update': refused('team_roles_filled', '23514') })
    expect(errorOf(await a.updateTeamRoles({ teamId: team, roles: [{ ...designer, slots: 1 }] }))).toEqual(kept)
    database({ ...saved(), 'team_roles delete': { data: [] } })
    expect(errorOf(await a.updateTeamRoles({ teamId: team, roles: [designer], removeIds: [role2] }))).toEqual(kept)
  })

  it('is for the leads', async () => {
    database(saved({ ...stored, owner_id: other, team_members: [{ user_id: me, is_lead: false }] }))
    expect(errorOf(await a.updateTeamRoles({ teamId: team, roles: [designer] }))).toMatchObject({
      key: 'errors.forbidden',
    })
    database({ 'teams select': { data: null } })
    expect(errorOf(await a.updateTeamRoles({ teamId: team, roles: [designer] }))).toMatchObject({
      key: 'errors.team_not_found',
    })
    expect(written()).toEqual([])
  })
})

describe('setRecruiting', () => {
  const place = (status: string) => ({ 'hackathon_teams select': { data: { hackathons: { status } } } })

  it('closes and opens the call', async () => {
    database({ 'teams update': { data: [{ id: team }] }, ...place('registration_open') })
    expect(await a.setRecruiting({ teamId: team, isRecruiting: false })).toMatchObject({ ok: true })
    expect(await a.setRecruiting({ teamId: team, isRecruiting: true })).toMatchObject({ ok: true })
    expect(db.writes().map((q) => q.values)).toEqual([{ is_recruiting: false }, { is_recruiting: true }])
  })

  it('does not open it again while the hackathon runs, and says when RLS refuses', async () => {
    database({ 'teams update': { data: [] }, ...place('in_progress') })
    expect(errorOf(await a.setRecruiting({ teamId: team, isRecruiting: true }))).toMatchObject({
      key: 'errors.team_frozen',
    })
    expect(written()).toEqual([])
    expect(errorOf(await a.setRecruiting({ teamId: team, isRecruiting: false }))).toMatchObject({
      key: 'errors.forbidden',
    })
  })
})

describe('applications', () => {
  const open = { is_open: true, slots: 2, filled_count: 1 }
  const taken = { is_open: true, slots: 1, filled_count: 1 }
  const looking = (roles: object[], waiting: object | null = null, team: object = {}) => ({
    'team_applications select': { data: waiting },
    'teams select': { data: { team_roles: roles, team_members: [{ user_id: other }], hackathon_teams: null, ...team } },
  })

  it('applies for a role with a few words, and counts it', async () => {
    database(looking([open]))
    db.rpc.mockReturnValue({ data: application })
    const input = { teamId: team, teamRoleId: role, message: ' Рисую ' }
    expect(await a.applyToTeam(input)).toEqual({ ok: true, data: { id: application } })
    expect(db.rpc.mock.calls).toEqual([
      ['apply_to_team', { p_team_id: team, p_team_role_id: role, p_message: 'Рисую' }],
    ])
    expect(counted()).toEqual([['team_application', { action: 'sent' }]])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('answers a second tap with the application that waits already', async () => {
    database(looking([open], { id: application }))
    expect(await a.applyToTeam({ teamId: team })).toEqual({ ok: true, data: { id: application } })
    expect(db.rpc).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()

    // Both at once: the unique index stops one of them.
    database(looking([open]))
    db.rpc.mockReturnValueOnce(refused('duplicate key', '23505')).mockReturnValueOnce({ data: application })
    expect(await a.applyToTeam({ teamId: team })).toEqual({ ok: true, data: { id: application } })
  })

  it('does not send an application that nobody could accept', async () => {
    const people = (n: number) => ({ team_members: Array(n).fill({ user_id: other }) })
    const hackathon_teams = { hackathons: { status: 'registration_open', max_team_size: 3 } }
    const complete = [
      looking([taken, { ...open, is_open: false }]),
      looking([open], null, people(8)),
      looking([open], null, { ...people(3), hackathon_teams }),
    ]
    for (const answers of complete) {
      database(answers)
      expect(errorOf(await a.applyToTeam({ teamId: team }))).toMatchObject({ key: 'errors.team_not_recruiting' })
    }
    expect(db.rpc).not.toHaveBeenCalled()
    // A team without roles takes anybody.
    database(looking([]))
    db.rpc.mockReturnValue({ data: application })
    expect(await a.applyToTeam({ teamId: team })).toMatchObject({ ok: true })
  })

  it('shows the page again when the refusal says that it was old', async () => {
    database(looking([open]))
    for (const reason of ['role_not_open', 'team_not_recruiting', 'team_frozen', 'too_many_applications']) {
      db.rpc.mockReturnValue(refused(reason))
      expect(errorOf(await a.applyToTeam({ teamId: team }))).toMatchObject({ key: `errors.${reason}` })
      expect(refresh, reason).toHaveBeenCalledOnce()
      refresh.mockClear()
    }
    db.rpc.mockReturnValue(refused('rate_limited', 'PT429'))
    expect(errorOf(await a.applyToTeam({ teamId: team }))).toMatchObject({ key: 'errors.rate_limited' })
    expect(refresh).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
  })

  it('withdraws, unless the lead was faster', async () => {
    database({ 'team_applications select': { data: { status: 'pending' } } })
    db.rpc.mockReturnValue({ data: 'withdrawn' })
    expect(await a.withdrawApplication({ applicationId: application })).toMatchObject({ data: { status: 'withdrawn' } })
    expect(counted()).toEqual([['team_application', { action: 'withdrawn' }]])
    db.rpc.mockReturnValue({ data: 'accepted' })
    expect(errorOf(await a.withdrawApplication({ applicationId: application }))).toMatchObject({
      key: 'errors.application_not_found',
    })
    expect(track).toHaveBeenCalledOnce()
  })

  it('decides once, whatever a second tap or a second lead does', async () => {
    const decide = (accept: boolean) => a.decideApplication({ applicationId: application, accept })
    database({ 'team_applications select': { data: { status: 'pending' } } })
    db.rpc.mockReturnValue({ data: 'accepted' })
    expect(await decide(true)).toMatchObject({ ok: true, data: { status: 'accepted' } })
    expect(counted()).toEqual([['team_application', { action: 'accepted' }]])
    expect(flushTelegram).toHaveBeenCalledOnce()

    database({ 'team_applications select': { data: { status: 'accepted' } } })
    expect(await decide(true)).toMatchObject({ ok: true })
    expect(errorOf(await decide(false))).toMatchObject({ key: 'errors.application_not_found' })
    expect(track).toHaveBeenCalledOnce()

    db.rpc.mockReturnValue(refused('role_full'))
    expect(errorOf(await decide(true))).toMatchObject({ key: 'errors.role_full' })
  })
})

describe('members', () => {
  it('leaves and removes by the two ids', async () => {
    database({ 'team_members delete': { data: [{ team_id: team }] } })
    expect(await a.leaveTeam({ teamId: team })).toEqual({ ok: true, data: undefined })
    expect(await a.removeMember({ teamId: team, userId: other })).toEqual({ ok: true, data: undefined })
    expect(db.writes().map((q) => q.filters)).toEqual([
      { team_id: team, user_id: me },
      { team_id: team, user_id: other },
    ])
  })

  it('tells a refusal from an earlier tap that went through', async () => {
    database({ 'team_members delete': { data: [] }, 'team_members select': { data: { user_id: other } } })
    expect(errorOf(await a.removeMember({ teamId: team, userId: other }))).toMatchObject({ key: 'errors.forbidden' })
    database({ 'team_members delete': { data: [] } })
    expect(await a.removeMember({ teamId: team, userId: other })).toMatchObject({ ok: true })
  })

  it('says why somebody cannot go', async () => {
    for (const reason of ['owner_cannot_leave', 'team_frozen']) {
      database({ 'team_members delete': refused(reason) })
      expect(errorOf(await a.leaveTeam({ teamId: team }))).toMatchObject({ key: `errors.${reason}` })
    }
  })

  it('hands over the lead, and a second tap finds it done', async () => {
    const give = () => a.transferLead({ teamId: team, newOwnerId: other })
    db.rpc.mockReturnValue({})
    expect(await give()).toEqual({ ok: true, data: undefined })
    expect(db.rpc.mock.calls).toEqual([['transfer_team_ownership', { p_team_id: team, p_new_owner: other }]])

    db.rpc.mockReturnValue(refused('forbidden', '42501'))
    database({ 'teams select': { data: { owner_id: other } } })
    expect(await give()).toMatchObject({ ok: true })
    database({ 'teams select': { data: { owner_id: 'somebody else' } } })
    expect(errorOf(await give())).toMatchObject({ key: 'errors.forbidden' })
    db.rpc.mockReturnValue(refused('new_owner_must_be_member'))
    expect(errorOf(await give())).toMatchObject({ key: 'errors.new_owner_must_be_member' })
  })
})
