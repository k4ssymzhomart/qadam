import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Server Actions of volunteering (P3 §5.7): what reaches the database, what comes back, what is counted. The RPCs
// and RLS check every rule again (pgTAP covers them).
type Failure = { code: string; message: string }
type Answer = { data: unknown; error: Failure | null }
type Query = { table: string; op: string; values?: unknown; filters: Record<string, unknown> }

const id = '11111111-1111-4111-8111-111111111111'
const me = '22222222-2222-4222-8222-222222222222'
const author = '33333333-3333-4333-8333-333333333333'
const school = '44444444-4444-4444-8444-444444444444'
const none = { isStudentMember: false, isStaff: false, isSchoolAdmin: false, isAdmin: false }
const base = { ...none, id: me, schoolId: school, locale: 'ru' }
const student = { ...base, role: 'student', grade: 9, isStudentMember: true }
const teacher = { ...base, role: 'teacher', grade: null, isStaff: true }
const zavuch = { ...teacher, role: 'school_admin', isSchoolAdmin: true }
let viewer: typeof student | typeof teacher

const queries: Query[] = []
let answer: (query: Query) => Answer | undefined
const rpc = vi.fn<(name: string, args?: unknown) => Answer>()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()
const countFeed = vi.fn<(...args: unknown[]) => Promise<number>>()

/** Remembers the query and answers it once it is awaited. */
const from = (table: string) => {
  const query: Query = { table, op: 'select', filters: {} }
  const run = async () => {
    queries.push(query)
    return answer(query) ?? { data: null, error: null }
  }
  const start = (op: string) => (values?: unknown) => {
    query.op = op
    query.values = values
    return chain
  }
  const filter = (column: string, value: unknown) => {
    query.filters[column] = value
    return chain
  }
  const chain = {
    select: () => chain,
    insert: start('insert'),
    update: start('update'),
    delete: start('delete'),
    eq: filter,
    in: filter,
    maybeSingle: run,
    then: (done: (v: Answer) => unknown, fail: (e: unknown) => unknown) => run().then(done, fail),
  }
  return chain
}
const call = (name: string, args?: unknown) => {
  const result = Promise.resolve(rpc(name, args))
  return Object.assign(result, { single: () => result })
}

vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/features/volunteer/queries', () => ({ countFeed }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: call, from }) }))

const a = await import('@/features/volunteer/actions')

const refused = (message: string) => ({ data: null, error: { code: 'P0001', message } })
const writes = () => queries.filter((q) => q.op !== 'select')
const wrote = () => writes()[0]!.values as Record<string, unknown>

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ now: new Date('2026-12-10T05:00:00Z'), toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  viewer = student
  queries.length = 0
  answer = () => undefined
  rpc.mockReturnValue({ data: null, error: null })
})

describe('joining', () => {
  it('answers with the place in the queue and counts the join without ids', async () => {
    rpc.mockReturnValue({ data: { status: 'waitlisted', waitlist_position: 3 }, error: null })
    expect(await a.joinInitiative({ initiativeId: id, entry: 'feed' })).toEqual({
      ok: true,
      data: { status: 'waitlisted', position: 3 },
    })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('join_initiative', { p_initiative_id: id })
    const [event, props] = track.mock.calls[0]!
    expect([event, props]).toEqual(['initiative_joined', { result: 'waitlisted', entry: 'feed' }])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('passes a refusal of the database on and counts nothing', async () => {
    rpc.mockReturnValue(refused('initiative_full'))
    expect(await a.joinInitiative({ initiativeId: id, entry: 'detail' })).toMatchObject({
      ok: false,
      error: { key: 'errors.initiative_full' },
    })
    expect(track).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('leaves, with how long before the start', async () => {
    answer = () => ({ data: { starts_at: '2026-12-10T15:00:00Z' }, error: null })
    rpc.mockReturnValue({ data: { promoted: 1 }, error: null })
    expect(await a.leaveInitiative({ initiativeId: id })).toEqual({ ok: true, data: { promoted: 1 } })
    expect(track.mock.calls[0]!.slice(0, 2)).toEqual([
      'signup_cancelled',
      { by: 'student', hours_before_start_bucket: '2-23' },
    ])
  })

  it('counts the actions for filters as they stand in the address', async () => {
    countFeed.mockResolvedValue(4)
    expect(await a.countInitiatives({ query: 'when=week&spots=free' })).toEqual({ ok: true, data: { count: 4 } })
    expect(countFeed).toHaveBeenCalledWith(expect.objectContaining({ when: 'week', spots: 'free' }), viewer)
  })
})

const form = {
  title: 'Clean garden',
  description: 'Bring gloves and a good mood.',
  category: 'ecology',
  format: 'offline',
  date: '2026-12-19',
  startTime: '10:00',
  durationHours: 3,
  location: 'Main gate',
  onlineUrl: '',
  offCampus: false,
  adultOnSite: false,
  capacity: 20,
  waitlistEnabled: true,
  gradeMin: null,
  gradeMax: null,
  visibility: 'public',
  partnerId: null,
  coordinatorIds: [] as string[],
  organizedBySchool: true,
  preferredCuratorId: null,
}
const stored = {
  status: 'published',
  registered_count: 5,
  proposed_by_student: false,
  starts_at: '2026-12-19T05:00:00Z',
  ends_at: '2026-12-19T08:00:00Z',
  partner_ids: [],
}
/** The row that is edited, and what the write returns */
const database = (row: object | null, saved: object[] = [{ id, status: 'draft' }]) => {
  answer = (q) => ({ data: q.op === 'select' ? row : saved, error: null })
}

describe('saveInitiative', () => {
  it('publishes, grants the coordinators until the end of the next day and counts it', async () => {
    viewer = teacher
    database(null)
    rpc.mockImplementation((name) => ({ data: name === 'set_initiative_status' ? 'published' : null, error: null }))
    expect(await a.saveInitiative({ ...form, intent: 'publish', coordinatorIds: [author, author] })).toEqual({
      ok: true,
      data: { id, status: 'published', coordinatorsFailed: 0 },
    })
    expect(wrote()).toMatchObject({
      school_id: school,
      starts_at: '2026-12-19T05:00:00.000Z',
      ends_at: '2026-12-19T08:00:00.000Z',
      hours_awarded: 3,
      visibility: 'public',
    })
    // Whether the school is named as the organiser is up to its administrators.
    expect(wrote()).not.toHaveProperty('organized_by_school')
    expect(rpc.mock.calls).toEqual([
      ['set_initiative_status', { p_initiative_id: id, p_status: 'published' }],
      [
        'grant_coordinator',
        { p_user_id: author, p_scope: 'initiative', p_scope_id: id, p_expires_at: '2026-12-20T18:59:00.000Z' },
      ],
    ])
    expect(track.mock.calls[0]!.slice(0, 2)).toEqual([
      'initiative_published',
      { format: 'offline', origin: 'teacher', capacity_bucket: '6-20', visibility: 'public' },
    ])
  })

  it('keeps the draft and names it when publishing fails', async () => {
    viewer = teacher
    database(null)
    rpc.mockReturnValue(refused('adult_on_site_required'))
    expect(await a.saveInitiative({ ...form, intent: 'publish', offCampus: true })).toEqual({
      ok: false,
      error: { key: 'errors.adult_on_site_required', field: 'adultOnSite' },
      draftId: id,
    })
    expect(writes()).toHaveLength(1)
    expect(track).not.toHaveBeenCalled()
  })

  it('writes the second attempt into the same draft', async () => {
    viewer = teacher
    database({ ...stored, status: 'draft', registered_count: 0 })
    rpc.mockReturnValue({ data: 'published', error: null })
    expect(await a.saveInitiative({ ...form, intent: 'publish', id })).toMatchObject({ ok: true })
    expect(writes()).toMatchObject([{ op: 'update', filters: { id } }])
  })

  it('takes from a student only what a proposal has', async () => {
    database(null)
    rpc.mockReturnValue({ data: 'pending_approval', error: null })
    const answered = await a.saveInitiative({
      ...form,
      intent: 'publish',
      hoursAwarded: 24,
      partnerId: author,
      coordinatorIds: [author],
      adultOnSite: true,
    })
    expect(answered).toMatchObject({ ok: true, data: { status: 'pending_approval' } })
    expect(wrote()).toMatchObject({ visibility: 'school', preferred_curator_id: null })
    for (const column of ['hours_awarded', 'partner_ids', 'adult_on_site', 'organized_by_school', 'status'])
      expect(wrote()).not.toHaveProperty(column)
    expect(rpc.mock.calls).toEqual([['set_initiative_status', { p_initiative_id: id, p_status: 'pending_approval' }]])
    expect(track).not.toHaveBeenCalled() // a proposal is not published yet
  })

  it('does not let an unverified student propose', async () => {
    viewer = { ...student, isStudentMember: false }
    expect(await a.saveInitiative({ ...form, intent: 'submit' })).toMatchObject({
      ok: false,
      error: { key: 'errors.only_verified_students' },
    })
    expect(queries).toEqual([])
  })

  it.each(['completed', 'cancelled'])('never touches a %s action', async (status) => {
    viewer = zavuch
    database({ ...stored, status })
    expect(await a.saveInitiative({ ...form, intent: 'publish', id })).toMatchObject({
      ok: false,
      error: { key: 'errors.forbidden' },
    })
    expect(writes()).toEqual([])
  })

  it('answers forbidden when the row is out of reach', async () => {
    viewer = teacher
    database(null)
    expect(await a.saveInitiative({ ...form, intent: 'draft', id })).toMatchObject({
      error: { key: 'errors.forbidden' },
    })
    database(stored, []) // readable, but RLS let nothing be written
    expect(await a.saveInitiative({ ...form, intent: 'draft', id })).toMatchObject({
      error: { key: 'errors.forbidden' },
    })
  })

  it('keeps a published action published, with its hours and enough places', async () => {
    viewer = zavuch
    database(stored, [{ id, status: 'published' }])
    expect(await a.saveInitiative({ ...form, intent: 'publish', id, capacity: 4 })).toEqual({
      ok: false,
      error: { key: 'volunteer.form.errors.capacity', field: 'capacity', values: { n: '5' } },
    })
    expect(await a.saveInitiative({ ...form, intent: 'publish', id })).toMatchObject({ ok: true })
    expect(wrote()).not.toHaveProperty('hours_awarded')
    expect(wrote()).toMatchObject({ organized_by_school: true })
    expect(writes()[0]!.filters.status).toEqual(['draft', 'pending_approval', 'published'])
    expect(rpc).not.toHaveBeenCalled()

    queries.length = 0
    await a.saveInitiative({ ...form, intent: 'publish', id, durationHours: 2 })
    expect(wrote()).toMatchObject({ hours_awarded: 2 })
  })

  it('names every wrong field, the topmost first', async () => {
    viewer = teacher
    expect(await a.saveInitiative({ ...form, intent: 'draft', title: '', location: '' })).toEqual({
      ok: false,
      error: {
        key: 'volunteer.form.errors.title',
        field: 'title',
        more: [{ key: 'volunteer.form.errors.location', field: 'location' }],
      },
    })
  })
})

const pending = {
  status: 'pending_approval',
  created_by: author,
  ends_at: '2026-12-19T08:00:00Z',
  format: 'offline',
  capacity: null,
  visibility: 'school',
}
describe('decideProposal', () => {
  const approve = { initiativeId: id, decision: 'approve', hours: 2, adultOnSite: true, grantOrganizer: true }

  beforeEach(() => {
    viewer = teacher
    database(pending)
  })

  it('approves with hours, makes the organiser a coordinator and counts it', async () => {
    rpc.mockImplementation((name) => ({ data: name === 'set_initiative_status' ? 'published' : null, error: null }))
    expect(await a.decideProposal(approve)).toEqual({ ok: true, data: { status: 'published', grantFailed: false } })
    expect(writes()).toMatchObject([{ values: { adult_on_site: true }, filters: { id, status: 'pending_approval' } }])
    expect(rpc.mock.calls).toMatchObject([
      ['set_initiative_status', { p_status: 'published', p_hours: 2 }],
      ['grant_coordinator', { p_user_id: author, p_scope_id: id }],
    ])
    expect(track.mock.calls[0]![1]).toEqual({
      format: 'offline',
      origin: 'student_proposal',
      capacity_bucket: '0',
      visibility: 'school',
    })
  })

  it('tells that the grant failed although the action is published', async () => {
    rpc.mockImplementation((name) =>
      name === 'set_initiative_status' ? { data: 'published', error: null } : refused('only_verified_students'),
    )
    expect(await a.decideProposal(approve)).toEqual({ ok: true, data: { status: 'published', grantFailed: true } })
  })

  it('returns with a reason', async () => {
    rpc.mockReturnValue({ data: 'draft', error: null })
    const answered = await a.decideProposal({ initiativeId: id, decision: 'return', reason: ' Add  a date ' })
    expect(answered).toMatchObject({ ok: true, data: { status: 'draft' } })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('set_initiative_status', {
      p_initiative_id: id,
      p_status: 'draft',
      p_reason: 'Add a date',
    })
    expect(track).not.toHaveBeenCalled()
  })

  it('tells the slower of two teachers that it is decided', async () => {
    const taken = { ok: false, error: { key: 'teacher.initiatives.decided', field: undefined } }
    database({ ...pending, status: 'published' })
    expect(await a.decideProposal(approve)).toEqual(taken)
    expect(rpc).not.toHaveBeenCalled()

    database(pending, []) // decided between reading and writing
    expect(await a.decideProposal(approve)).toEqual(taken)

    database(pending)
    rpc.mockReturnValue(refused('invalid_transition'))
    expect(await a.decideProposal(approve)).toEqual(taken)
    expect(refresh).toHaveBeenCalledTimes(3)
    expect(track).not.toHaveBeenCalled()
  })

  it('is for the school only', async () => {
    viewer = student
    expect(await a.decideProposal(approve)).toMatchObject({ error: { key: 'errors.forbidden' } })
    expect(queries).toEqual([])
  })
})

describe('the end of an action and of a grant', () => {
  it('cancels with a reason', async () => {
    viewer = teacher
    answer = () => ({ data: { starts_at: '2026-12-10T06:00:00Z' }, error: null })
    expect(await a.cancelInitiative({ initiativeId: id, reason: 'Rain' })).toMatchObject({ ok: true })
    expect(track.mock.calls[0]!.slice(0, 2)).toEqual([
      'signup_cancelled',
      { by: 'organiser', hours_before_start_bucket: '0-1' },
    ])
    expect(await a.cancelInitiative({ initiativeId: id, reason: ' ' })).toMatchObject({ error: { field: 'reason' } })
  })

  it('deletes a draft and leaves its page', async () => {
    database(null, [{ id }])
    await expect(a.deleteDraft({ initiativeId: id })).rejects.toThrow('REDIRECT /volunteer?seg=mine')
    viewer = teacher
    await expect(a.deleteDraft({ initiativeId: id })).rejects.toThrow('REDIRECT /teacher/initiatives')
    expect(writes()[0]!.filters).toEqual({ id, status: 'draft' })
    database(null, [])
    expect(await a.deleteDraft({ initiativeId: id })).toMatchObject({ error: { key: 'errors.forbidden' } })
  })

  it('refuses a grant that has ended or lasts longer than a year', async () => {
    viewer = teacher
    const grant = (expiresAt: string) => a.grantInitiativeCoordinator({ initiativeId: id, userId: author, expiresAt })
    for (const until of ['2026-12-09T10:00', '2028-01-01T10:00', 'soon'])
      expect(await grant(until), until).toMatchObject({ error: { field: 'expiresAt' } })
    expect(rpc).not.toHaveBeenCalled()
    expect(await grant('2026-12-20T10:00')).toMatchObject({ ok: true })
    expect(rpc.mock.calls[0]![1]).toMatchObject({ p_expires_at: '2026-12-20T05:00:00.000Z' })
  })
})
