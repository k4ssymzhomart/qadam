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
    match: (columns: Record<string, unknown>) => (Object.assign(query.filters, columns), chain),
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
  redirect: (to: string, type = 'push') => {
    throw new Error(`REDIRECT ${type} ${to}`)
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
    expect(flushTelegram).not.toHaveBeenCalled()
  })

  it('brings the page up to date when the refusal shows that it was old', async () => {
    const join = () => a.joinInitiative({ initiativeId: id, entry: 'detail' })
    const leave = () => a.leaveInitiative({ initiativeId: id })
    const old = ['initiative_not_open', 'initiative_full', 'signup_closed', 'grade_out_of_range']
    for (const reason of [...old, 'only_verified_students']) {
      rpc.mockReturnValue(refused(reason))
      await join()
      expect(refresh, reason).toHaveBeenCalledOnce()
      refresh.mockClear()
    }
    for (const reason of ['event_started', 'cannot_leave_after_attendance']) {
      rpc.mockReturnValue(refused(reason))
      await leave()
      expect(refresh, reason).toHaveBeenCalledOnce()
      refresh.mockClear()
    }
    for (const reason of ['rate_limited', 'something else']) {
      rpc.mockReturnValue(refused(reason))
      await join()
      await leave()
    }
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
  id,
  status: 'published',
  registered_count: 5,
  proposed_by_student: false,
  approved_by: me,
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

  it('goes on with the row of the first attempt when its answer was lost', async () => {
    viewer = teacher
    answer = (q) =>
      q.op === 'insert'
        ? { data: null, error: { code: '23505', message: 'duplicate key' } }
        : { data: q.op === 'select' ? stored : [{ id, status: 'published' }], error: null }
    expect(await a.saveInitiative({ ...form, intent: 'publish', newId: id })).toEqual({
      ok: true,
      data: { id, status: 'published', coordinatorsFailed: 0 },
    })
    expect(writes()).toMatchObject([
      { op: 'insert', values: { id } },
      { op: 'update', filters: { id }, values: { title: form.title } },
    ])
    expect(rpc).not.toHaveBeenCalled() // the school has heard about it already

    // somebody else's row, which this person cannot even read
    answer = (q) => (q.op === 'insert' ? { data: null, error: { code: '23505', message: '' } } : undefined)
    expect(await a.saveInitiative({ ...form, intent: 'publish', newId: id })).toMatchObject({
      error: { key: 'errors.forbidden' },
    })
  })

  it('writes only what this person changed over a newer row', async () => {
    viewer = teacher
    const moved = { ...stored, starts_at: '2026-12-20T05:00:00Z', ends_at: '2026-12-20T08:00:00Z' }
    const save = async (changed: string[], over: object = {}) => {
      queries.length = 0
      database(moved, [{ id, status: 'published' }])
      expect(await a.saveInitiative({ ...form, ...over, intent: 'draft', id, changed })).toMatchObject({ ok: true })
      return writes().map((q) => q.values)
    }
    expect(await save(['title', 'description'])).toEqual([
      { title: form.title, description: form.description, summary: form.description },
    ])
    // Another length from the new start, not from the one the form still shows
    expect(await save(['durationHours'], { durationHours: 2 })).toEqual([
      { ends_at: '2026-12-20T07:00:00.000Z', hours_awarded: 2 },
    ])
    expect(await save(['startTime'], { startTime: '12:00' })).toEqual([
      { starts_at: '2026-12-19T07:00:00.000Z', ends_at: '2026-12-19T10:00:00.000Z' },
    ])
    // The format decides which of the places count
    expect(
      await save(['format', 'location', 'onlineUrl'], { format: 'online', onlineUrl: 'https://meet.test/a' }),
    ).toEqual([
      { format: 'online', location: null, online_url: 'https://meet.test/a', off_campus: false, adult_on_site: false },
    ])
    expect(await save([])).toEqual([])
  })

  it('approves only the version of a proposal that the form has shown', async () => {
    viewer = teacher
    const proposal = { ...stored, status: 'pending_approval', proposed_by_student: true, updated_at: 'v2' }
    const approve = (version: string, over: object = {}) =>
      a.saveInitiative({ ...form, ...over, intent: 'publish', id, version, changed: [] })
    database(proposal, [{ id, status: 'pending_approval' }])
    rpc.mockReturnValue({ data: 'published', error: null })
    expect(await approve('v1')).toMatchObject({ error: { key: 'teacher.initiatives.changed' } })
    expect(refresh).toHaveBeenCalledOnce()
    expect([writes(), rpc.mock.calls]).toEqual([[], []])

    // Without the adult nothing is written either: a write of my own would make the shown version old
    expect(await approve('v2', { offCampus: true })).toEqual({
      ok: false,
      error: { key: 'errors.adult_on_site_required', field: 'adultOnSite' },
    })
    expect(writes()).toEqual([])

    expect(await approve('v2')).toMatchObject({ ok: true, data: { status: 'published' } })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('set_initiative_status', {
      p_initiative_id: id,
      p_status: 'published',
      p_hours: 3,
    })
    database({ ...proposal, status: 'published', approved_by: author })
    expect(await approve('v2')).toMatchObject({ error: { key: 'teacher.initiatives.decided' } })
    database({ ...proposal, status: 'published', approved_by: me }) // the answer to my first tap was lost
    expect(await approve('v2')).toMatchObject({ ok: true, data: { status: 'published' } })
    expect(rpc).toHaveBeenCalledOnce()

    // «Сохранить изменения» writes the own changes only, so it may meet a newer version
    database(proposal, [{ id, status: 'pending_approval' }])
    expect(await a.saveInitiative({ ...form, intent: 'draft', id, version: 'v1', changed: ['title'] })).toMatchObject({
      ok: true,
    })
  })

  it.each(['publish', 'draft'])('leaves the draft of a student to the student (%s)', async (intent) => {
    viewer = zavuch // curates every action of the school, so the database would let an old form write
    database({ ...stored, status: 'draft', proposed_by_student: true, updated_at: 'v2' })
    expect(await a.saveInitiative({ ...form, intent, id, version: 'v1', changed: ['title'] })).toMatchObject({
      ok: false,
      error: { key: 'teacher.initiatives.changed' },
    })
    expect([writes(), rpc.mock.calls]).toEqual([[], []])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('approves nothing that the student has saved after it was read', async () => {
    viewer = teacher
    const proposal = { ...stored, status: 'pending_approval', proposed_by_student: true, updated_at: 'v1' }
    database(proposal, []) // the write names the version, and the row has another one by now
    const answered = await a.saveInitiative({ ...form, intent: 'publish', id, version: 'v1', changed: ['title'] })
    expect(answered).toMatchObject({ ok: false, error: { key: 'teacher.initiatives.changed' } })
    expect(writes()).toMatchObject([{ filters: { id, updated_at: 'v1' } }])
    expect([rpc.mock.calls, refresh.mock.calls]).toEqual([[], [[]]])
  })

  it('gives the form its own version when the write went through and the approval did not', async () => {
    viewer = teacher
    const proposal = { ...stored, status: 'pending_approval', proposed_by_student: true, updated_at: 'v1' }
    database(proposal, [{ id, status: 'pending_approval' }])
    rpc.mockReturnValue(refused('unexpected'))
    const failed = await a.saveInitiative({ ...form, intent: 'publish', id, version: 'v1', changed: ['title'] })
    expect(failed).toMatchObject({ ok: false, draftId: id })
    expect(writes()).toHaveLength(1)
    expect(refresh).toHaveBeenCalledOnce()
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
  approved_by: null as string | null,
  updated_at: '2026-12-09T05:00:00.123456+00:00',
  starts_at: '2026-12-19T05:00:00Z',
  ends_at: '2026-12-19T08:00:00Z',
  off_campus: true,
  adult_on_site: false,
  format: 'offline',
  capacity: null,
  visibility: 'school',
}
describe('decideProposal', () => {
  const approve = {
    initiativeId: id,
    decision: 'approve',
    version: pending.updated_at,
    hours: 2,
    adultOnSite: true,
    grantOrganizer: true,
  }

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

    database(pending)
    rpc.mockReturnValue(refused('invalid_transition'))
    expect(await a.decideProposal(approve)).toEqual(taken)
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(track).not.toHaveBeenCalled()
  })

  it('publishes only what the teacher has seen', async () => {
    database({ ...pending, updated_at: '2026-12-09T05:00:01+00:00' })
    expect(await a.decideProposal(approve)).toMatchObject({ error: { key: 'teacher.initiatives.changed' } })
    expect(refresh).toHaveBeenCalledOnce()
    expect([writes(), rpc.mock.calls]).toEqual([[], []])
    // Returning needs no second look: nothing goes out
    rpc.mockReturnValue({ data: 'draft', error: null })
    expect(await a.decideProposal({ initiativeId: id, decision: 'return', reason: 'Add a date' })).toMatchObject({
      ok: true,
    })
  })

  it('does not publish an action whose day has passed, but returns it', async () => {
    database({ ...pending, starts_at: '2026-12-10T04:59:00Z' })
    expect(await a.decideProposal(approve)).toMatchObject({ error: { key: 'teacher.initiatives.startPassed' } })
    expect([writes(), rpc.mock.calls]).toEqual([[], []])
    expect(refresh).toHaveBeenCalledOnce() // the page then offers «Изменить» in the place of «Одобрить»
    rpc.mockReturnValue({ data: 'draft', error: null })
    expect(await a.decideProposal({ initiativeId: id, decision: 'return', reason: 'Add a date' })).toMatchObject({
      ok: true,
    })
  })

  it('answers the second attempt after a lost answer like the first', async () => {
    // Approving changed the row and its day may be here by now: neither is asked once it is mine
    database({
      ...pending,
      status: 'published',
      approved_by: me,
      updated_at: 'later',
      starts_at: '2026-12-10T04:00:00Z',
    })
    expect(await a.decideProposal(approve)).toEqual({ ok: true, data: { status: 'published', grantFailed: false } })
    expect(refresh).toHaveBeenCalledOnce()
    expect([writes(), rpc.mock.calls, track.mock.calls]).toEqual([[], [], []])
    const other = { ...pending, status: 'published', approved_by: author }
    database(other)
    expect(await a.decideProposal(approve)).toMatchObject({ error: { key: 'teacher.initiatives.decided' } })
  })

  it('approves nothing that was saved or decided a moment ago', async () => {
    database(pending, [])
    expect(await a.decideProposal(approve)).toMatchObject({ error: { key: 'teacher.initiatives.changed' } })
    expect(writes()).toMatchObject([{ filters: { updated_at: approve.version } }])
    expect([rpc.mock.calls, refresh.mock.calls]).toEqual([[], [[]]])
  })

  it('hands over the version its own write has made when the approval then fails', async () => {
    database(pending, [{ updated_at: 'mine' }])
    rpc.mockReturnValue(refused('unexpected'))
    expect(await a.decideProposal(approve)).toMatchObject({ ok: false, version: 'mine' })
  })

  it('asks for the adult before it writes anything', async () => {
    expect(await a.decideProposal({ ...approve, adultOnSite: false })).toMatchObject({
      error: { key: 'errors.adult_on_site_required', field: 'adultOnSite' },
    })
    expect([writes(), rpc.mock.calls]).toEqual([[], []])
    database({ ...pending, adult_on_site: true }) // ticked by a teacher in the form
    rpc.mockReturnValue({ data: 'published', error: null })
    expect(await a.decideProposal(approve)).toMatchObject({ ok: true })
    expect(writes()).toEqual([])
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
    // Nobody comes back to it, nor to a list that still has it
    await expect(a.deleteDraft({ initiativeId: id })).rejects.toThrow('REDIRECT replace /volunteer?seg=mine')
    expect(refresh).toHaveBeenCalledOnce()
    viewer = teacher
    await expect(a.deleteDraft({ initiativeId: id })).rejects.toThrow('REDIRECT replace /teacher/initiatives')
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
