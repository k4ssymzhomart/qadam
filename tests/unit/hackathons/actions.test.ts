import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HackathonFormValues } from '@/features/hackathons/types'
import { mockDb, refused, type Answer, type Query } from '../teams/mock-db'

// The Server Actions of the hackathons (P4 §5.5): what an edit may still change, what a second tap finds, and what happens
// when the second of two steps fails.
const me = '22222222-2222-4222-8222-222222222222'
const mate = '33333333-3333-4333-8333-333333333333'
const school = '44444444-4444-4444-8444-444444444444'
const id = '40000000-0000-4000-a000-000000000001'
const team = '30000000-0000-4000-a000-000000000001'
const work = '50000000-0000-4000-a000-000000000001'
const work2 = '50000000-0000-4000-a000-000000000002'
const partner = '60000000-0000-4000-a000-000000000001'
const base = { id: me, schoolId: school, locale: 'ru', isStudentMember: false, isStaff: false, isAdmin: false }
const teacher = { ...base, role: 'teacher', grade: null, isStaff: true }
const student = { ...base, role: 'student', grade: 9, isStudentMember: true }
let viewer: typeof teacher | typeof student

const db = mockDb()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()
const redirected = vi.fn<(to: string, type?: string) => void>()
const getWorkForm = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/navigation', () => ({
  redirect: (to: string, type?: string) => {
    redirected(to, type)
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'kk' }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/features/works/queries', () => ({ getWorkForm }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))

const a = await import('@/features/hackathons/actions')

/** Answers by table and operation; a list is used up from the front, its last answer stays. */
const database = (answers: Record<string, Answer | Answer[] | ((query: Query) => Answer)>) => {
  const left = Object.fromEntries(Object.entries(answers).map(([key, v]) => [key, Array.isArray(v) ? [...v] : v]))
  db.answer.mockImplementation((query) => {
    const found = left[`${query.table} ${query.op}`]
    if (Array.isArray(found)) return found.length > 1 ? found.shift() : found[0]
    return typeof found === 'function' ? found(query) : found
  })
}
const written = () => db.writes().map(({ op, table }) => `${op} ${table}`)
/** What the database was asked to do; `hackathon_submissions` only reads. */
const called = () => db.rpc.mock.calls.map(([name]) => name).filter((name) => name !== 'hackathon_submissions')
const errorOf = (result: unknown) => (result as { error?: { key: string; field?: string } }).error
const keyOf = (result: unknown) => errorOf(result)?.key

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date('2026-12-10T05:00:00Z'), toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
  viewer = teacher
})

const form: HackathonFormValues = {
  id: null,
  title: 'BINOM Hack',
  summary: '',
  description: 'Правила',
  registrationOpensAt: '',
  registrationClosesAt: '2026-12-18T18:00',
  startsAt: '2026-12-20T10:00',
  endsAt: '2026-12-21T18:00',
  submissionDeadline: '2026-12-21T16:00',
  minTeamSize: 2,
  maxTeamSize: 5,
  maxTeams: null,
  partnerId: null,
  visibility: 'school',
}
/** The same hackathon as PostgREST returns it, with the seconds that the seed has */
const row = {
  school_id: school,
  status: 'announced',
  title: 'BINOM Hack',
  summary: null,
  description: 'Правила',
  partner_id: null,
  visibility: 'school',
  registration_opens_at: null,
  registration_closes_at: '2026-12-18T13:00:00+00:00',
  starts_at: '2026-12-20T05:00:27.123+00:00',
  ends_at: '2026-12-21T13:00:00+00:00',
  submission_deadline: '2026-12-21T11:00:00+00:00',
  min_team_size: 2,
  max_team_size: 5,
  max_teams: null,
}
const save = (change: object = {}) => a.saveHackathon({ ...form, ...change })

describe('saveHackathon: a new one', () => {
  const fresh = { 'hackathons select': { data: null }, 'hackathons insert': { data: { id } } }

  it('writes every field on the clock of Almaty and leads there', async () => {
    database(fresh)
    await expect(save()).rejects.toThrow(`REDIRECT /hackathons/${id}`)
    expect(db.writes()).toHaveLength(1)
    expect(db.writes()[0]!.values).toEqual({
      school_id: school,
      title: 'BINOM Hack',
      summary: null,
      description: 'Правила',
      partner_id: null,
      visibility: 'school',
      registration_opens_at: null,
      registration_closes_at: '2026-12-18T18:00:00+05:00',
      starts_at: '2026-12-20T10:00:00+05:00',
      ends_at: '2026-12-21T18:00:00+05:00',
      submission_deadline: '2026-12-21T16:00:00+05:00',
      min_team_size: 2,
      max_team_size: 5,
      max_teams: null,
    })
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('takes the place of the form in the history, and the list behind it is read again', async () => {
    database(fresh)
    await expect(save()).rejects.toThrow('REDIRECT')
    expect(redirected.mock.calls).toEqual([[`/hackathons/${id}`, 'replace']])
    expect(refresh).toHaveBeenCalledOnce()
    expect(refresh.mock.invocationCallOrder[0]!).toBeLessThan(redirected.mock.invocationCallOrder[0]!)
  })

  it('opens the registration at once when asked to', async () => {
    database(fresh)
    db.rpc.mockReturnValue({ data: 'registration_open' })
    await expect(save({ openRegistrationNow: true })).rejects.toThrow(`REDIRECT /hackathons/${id}`)
    expect(db.rpc.mock.calls).toEqual([['set_hackathon_status', { p_hackathon_id: id, p_status: 'registration_open' }]])
    expect(flushTelegram).toHaveBeenCalledOnce()
  })

  it('says that it exists when only the registration did not open', async () => {
    database(fresh)
    db.rpc.mockReturnValue(refused('x', '08006'))
    expect(await save({ openRegistrationNow: true })).toEqual({
      ok: false,
      error: { key: 'hackathons.builder.openFailed', field: undefined },
      savedId: id,
    })
    expect(flushTelegram).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledOnce() // the list has to show it all the same
  })

  it('finds the hackathon of a first tap whose answer was lost, and goes on from there', async () => {
    database({ 'hackathons select': [{ data: { id } }, { data: row }] })
    db.rpc.mockReturnValue({ data: 'registration_open' })
    await expect(save({ openRegistrationNow: true })).rejects.toThrow(`REDIRECT /hackathons/${id}`)
    expect(db.queries[0]!.filters).toEqual({
      created_by: me,
      title: 'BINOM Hack',
      starts_at: '2026-12-20T05:00:00.000Z',
      'created_at>': '2026-12-10T04:50:00.000Z',
    })
    expect(written()).toEqual([])
    expect(called()).toEqual(['set_hackathon_status'])
  })

  it('does not call the school to a registration that begins later', async () => {
    database(fresh)
    const later = { openRegistrationNow: true, registrationOpensAt: '2026-12-10T10:01' } // one minute ahead in Almaty
    expect(errorOf(await save(later))).toEqual({
      key: 'hackathons.builder.openNowLater',
      field: 'registrationOpensAt',
    })
    expect(written()).toEqual([])
    db.rpc.mockReturnValue({ data: 'registration_open' })
    await expect(save({ ...later, registrationOpensAt: '2026-12-10T10:00' })).rejects.toThrow('REDIRECT')
    expect(called()).toEqual(['set_hackathon_status'])
  })

  it('does not call it to a registration that is over: a wrong year could not be taken back', async () => {
    database(fresh)
    db.rpc.mockReturnValue({ data: 'registration_open' })
    const openRegistrationNow = true
    const over = { key: 'hackathons.builder.errRegistrationPast' }
    const until = (registrationClosesAt: string) => save({ openRegistrationNow, registrationClosesAt })
    expect(errorOf(await until('2026-12-10T10:00'))).toEqual({ ...over, field: 'registrationClosesAt' }) // now in Almaty
    // Without an end of its own the registration goes on until the start
    const wrongYear = {
      registrationClosesAt: '',
      startsAt: '2026-01-12T10:00',
      endsAt: '2026-01-13T18:00',
      submissionDeadline: '',
    }
    expect(errorOf(await save({ ...wrongYear, openRegistrationNow }))).toEqual({ ...over, field: 'startsAt' })
    expect(written()).toEqual([])
    expect(db.rpc).not.toHaveBeenCalled()
    // Only announced, it tells nobody and can still be changed or deleted
    await expect(save(wrongYear)).rejects.toThrow('REDIRECT')
    expect(called()).toEqual([])
    for (const at of ['2026-12-10T10:01', '']) await expect(until(at)).rejects.toThrow('REDIRECT')
    expect(called()).toEqual(['set_hackathon_status', 'set_hackathon_status'])
  })

  it('is for verified staff, without a redirect', async () => {
    for (const who of [student, { ...teacher, isStaff: false }, { ...teacher, role: 'admin', isStaff: false }]) {
      viewer = who
      expect(keyOf(await save())).toBe('errors.forbidden')
    }
    expect(db.queries).toEqual([])
  })

  it('takes only a partner that can be seen, and names the field of a wrong date', async () => {
    database({ ...fresh, 'partners select': { data: null } })
    expect(errorOf(await save({ partnerId: partner }))).toEqual({ key: 'errors.invalid_input', field: 'partnerId' })
    expect(errorOf(await save({ endsAt: '2026-12-19T10:00', submissionDeadline: '' }))).toMatchObject({
      key: 'hackathons.builder.errEnd',
      field: 'endsAt',
    })
    expect(written()).toEqual([])
  })
})

describe('saveHackathon: an edit', () => {
  const stored = (change: object = {}, more: Parameters<typeof database>[0] = {}) =>
    database({
      'hackathons select': { data: { ...row, ...change } },
      'hackathons update': { data: [{ id }] },
      ...more,
    })
  const edit = (change: object = {}) => save({ id, ...change })

  it('writes only what has changed; the seconds of a stored time are no change', async () => {
    stored()
    await expect(edit()).rejects.toThrow(`REDIRECT /hackathons/${id}`)
    expect(written()).toEqual([])
    await expect(edit({ title: 'BINOM Hack 2', maxTeams: 10 })).rejects.toThrow('REDIRECT')
    expect(db.writes()).toMatchObject([
      { values: { title: 'BINOM Hack 2', max_teams: 10 }, filters: { id, status: 'announced' } },
    ])
    expect(Object.keys(db.writes()[0]!.values as object)).toEqual(['title', 'max_teams'])
  })

  it('leaves alone what a colleague has saved since the form was opened', async () => {
    const theirs = { submission_deadline: '2026-12-21T12:30:00+00:00', visibility: 'school' }
    stored({ status: 'in_progress', ...theirs })
    const older = { visibility: 'public', summary: 'Решения для города' }
    await expect(edit({ ...older, changed: ['summary'] })).rejects.toThrow('REDIRECT')
    // Begun by a colleague after another change of its start: an older form does not stumble over the locked field
    stored({ status: 'in_progress', starts_at: '2026-12-20T07:00:00+00:00' })
    await expect(edit({ ...older, changed: ['summary'] })).rejects.toThrow('REDIRECT')
    expect(db.writes().map((q) => q.values)).toEqual(Array(2).fill({ summary: 'Решения для города' }))
  })

  it('checks a change against what a colleague has saved, and shows it', async () => {
    stored({ starts_at: '2026-12-21T06:00:00+00:00' }) // now 21 December, 11:00
    expect(await edit({ submissionDeadline: '2026-12-20T20:00', changed: ['submissionDeadline'] })).toEqual({
      ok: false,
      error: { key: 'hackathons.builder.errDeadline', field: 'submissionDeadline' },
    })
    stored({ registration_opens_at: '2026-12-19T05:00:00+00:00', max_team_size: 3 })
    const error = errorOf(
      await edit({
        registrationClosesAt: '2026-12-19T09:00',
        minTeamSize: 4,
        changed: ['registrationClosesAt', 'minTeamSize'],
      }),
    )
    expect(error).toEqual({
      key: 'hackathons.builder.errRegistrationOrder',
      field: 'registrationClosesAt',
      more: [{ key: 'hackathons.builder.errTeamSize', field: 'minTeamSize' }],
    })
    expect(written()).toEqual([])
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('takes only the names of its own fields', async () => {
    stored()
    const names = ['status', 'school_id', 'title', 'toString']
    await expect(edit({ title: 'Новое имя', summary: 'x', status: 'finished', changed: names })).rejects.toThrow(
      'REDIRECT',
    )
    expect(db.writes().map((q) => q.values)).toEqual([{ title: 'Новое имя' }])
  })

  it('never touches the status: the page of the hackathon opens the registration', async () => {
    for (const status of ['announced', 'registration_open']) {
      stored({ status })
      await expect(edit({ openRegistrationNow: true, title: 'Новое имя' })).rejects.toThrow('REDIRECT')
    }
    expect(db.writes().map((q) => q.values)).toEqual(Array(2).fill({ title: 'Новое имя' }))
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('leaves a hackathon of another school alone', async () => {
    stored({ school_id: 'another' })
    expect(keyOf(await edit({ title: 'Чужой' }))).toBe('errors.forbidden')
    database({ 'hackathons select': { data: null } })
    expect(keyOf(await edit())).toBe('errors.hackathon_not_found')
    expect(written()).toEqual([])
  })

  it('keeps the rules that the teams already play by', async () => {
    const locked = { key: 'hackathons.builder.errLocked' }
    const refusals: [string, object, string][] = [
      ['in_progress', { startsAt: '2026-12-20T11:00' }, 'startsAt'],
      ['in_progress', { registrationClosesAt: '2026-12-19T18:00' }, 'registrationClosesAt'],
      ['in_progress', { maxTeamSize: 6 }, 'maxTeamSize'],
      ['in_progress', { maxTeams: 3 }, 'maxTeams'],
      ['judging', { submissionDeadline: '2026-12-21T17:00' }, 'submissionDeadline'],
      ['finished', { endsAt: '2026-12-22T18:00' }, 'endsAt'],
    ]
    for (const [status, change, field] of refusals) {
      stored({ status })
      expect(errorOf(await edit(change)), `${status} ${field}`).toEqual({ ...locked, field })
    }
    expect(written()).toEqual([])
    expect(refresh).toHaveBeenCalledTimes(refusals.length)

    for (const status of ['in_progress', 'judging', 'finished']) {
      stored({ status })
      await expect(edit({ description: 'Правила и призы', visibility: 'public' })).rejects.toThrow('REDIRECT')
    }
    expect(db.writes().map((q) => q.values)).toEqual(
      Array(3).fill({ description: 'Правила и призы', visibility: 'public' }),
    )
  })

  it('moves the deadline of a running hackathon, but not into the past', async () => {
    vi.setSystemTime(new Date('2026-12-21T09:00:00Z')) // 14:00 in Almaty
    stored({ status: 'in_progress' })
    await expect(edit({ submissionDeadline: '2026-12-21T17:30' })).rejects.toThrow('REDIRECT')
    const past = { key: 'hackathons.builder.errDeadlinePast' }
    expect(errorOf(await edit({ submissionDeadline: '2026-12-21T13:59' }))).toEqual({
      ...past,
      field: 'submissionDeadline',
    })
    // Without a deadline the materials are taken until the end.
    expect(errorOf(await edit({ submissionDeadline: '', endsAt: '2026-12-21T13:30' }))).toEqual({
      ...past,
      field: 'endsAt',
    })
    expect(db.writes()).toHaveLength(1)
    await expect(edit({ submissionDeadline: '' })).rejects.toThrow('REDIRECT')
    // An old deadline that nobody touches does not stand in the way of a better text.
    vi.setSystemTime(new Date('2026-12-21T12:00:00Z'))
    await expect(edit({ title: 'BINOM Hack 2026' })).rejects.toThrow('REDIRECT')
  })

  it('does not push registered teams out', async () => {
    const people = (n: number) => ({ teams: { team_members: Array(n).fill({ user_id: me }) } })
    stored({ status: 'registration_open' }, { 'hackathon_teams select': { data: [people(4), people(2)] } })
    expect(errorOf(await edit({ maxTeamSize: 3 }))).toEqual({
      key: 'hackathons.builder.errMaxBelowTeam',
      field: 'maxTeamSize',
      values: { n: '4' },
    })
    expect(errorOf(await edit({ maxTeams: 1 }))).toEqual({
      key: 'hackathons.builder.errMaxTeamsBelow',
      field: 'maxTeams',
      values: { n: '2' },
    })
    expect(written()).toEqual([])
    await expect(edit({ maxTeamSize: 4, maxTeams: 2 })).rejects.toThrow('REDIRECT')
  })

  it('writes nothing when the status has changed meanwhile', async () => {
    stored({}, { 'hackathons update': { data: [] } })
    expect(keyOf(await edit({ title: 'Другое имя' }))).toBe('errors.invalid_transition')
    expect(refresh).toHaveBeenCalledOnce()
  })
})

describe('deleteHackathon', () => {
  it('deletes an announced one and leads to the list', async () => {
    database({ 'hackathons delete': { data: [{ id }] } })
    await expect(a.deleteHackathon({ id })).rejects.toThrow('REDIRECT /teacher/hackathons')
    expect(db.writes()[0]!.filters).toEqual({ id, status: 'announced' })
    // «Назад» must not open the form of what is gone, and the list is read again
    expect(redirected.mock.calls).toEqual([['/teacher/hackathons', 'replace']])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('tells a second tap from a refusal', async () => {
    const left = (status: string | null) =>
      database({ 'hackathons delete': { data: [] }, 'hackathons select': { data: status && { status } } })
    left(null)
    await expect(a.deleteHackathon({ id })).rejects.toThrow('REDIRECT /teacher/hackathons')
    left('registration_open')
    expect(keyOf(await a.deleteHackathon({ id }))).toBe('hackathons.builder.errDelete')
    left('announced')
    expect(keyOf(await a.deleteHackathon({ id }))).toBe('errors.forbidden')
    viewer = student
    db.queries.length = 0
    expect(keyOf(await a.deleteHackathon({ id }))).toBe('errors.forbidden')
    expect(db.queries).toEqual([])
  })
})

describe('setHackathonStatus', () => {
  const next = (status: string) => a.setHackathonStatus({ hackathonId: id, status })

  it('moves on and writes to the school once', async () => {
    database({ 'hackathons select': [{ data: row }, { data: { ...row, status: 'registration_open' } }] })
    db.rpc.mockReturnValue({ data: 'registration_open' })
    expect(await next('registration_open')).toEqual({ ok: true, data: { status: 'registration_open' } })
    expect(await next('registration_open')).toMatchObject({ ok: true })
    expect(called()).toEqual(['set_hackathon_status'])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('does not open the registration before its time: the school hears of it only once', async () => {
    const opens = (registration_opens_at: string | null) =>
      database({ 'hackathons select': { data: { ...row, registration_opens_at } } })
    db.rpc.mockReturnValue({ data: 'registration_open' })
    opens('2026-12-10T05:00:01+00:00')
    expect(keyOf(await next('registration_open'))).toBe('hackathons.builder.openNowLater')
    expect(db.rpc).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledOnce()
    for (const at of ['2026-12-10T05:00:00+00:00', null]) {
      opens(at)
      expect(await next('registration_open')).toMatchObject({ ok: true })
    }
    // A date that nobody has cleared does not hold up the hackathon itself.
    database({
      'hackathons select': {
        data: { ...row, status: 'registration_open', registration_opens_at: '2027-01-10T05:00:00Z' },
      },
    })
    expect(await next('in_progress')).toMatchObject({ ok: true })
    expect(flushTelegram).toHaveBeenCalledTimes(3)
  })

  it('does not open a registration that is over', async () => {
    const hackathon = (registration_closes_at: string | null, change: object = {}) =>
      database({ 'hackathons select': { data: { ...row, registration_closes_at, ...change } } })
    const now = '2026-12-10T05:00:00+00:00'
    db.rpc.mockReturnValue({ data: 'registration_open' })
    for (const [closes, starts_at] of [
      [now, row.starts_at],
      [null, now], // without an end of its own it goes on until the start
    ] as const) {
      hackathon(closes, { starts_at })
      expect(keyOf(await next('registration_open'))).toBe('hackathons.builder.errRegistrationPast')
    }
    expect(db.rpc).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledTimes(2)
    for (const closes of ['2026-12-10T05:00:01+00:00', null]) {
      hackathon(closes)
      expect(await next('registration_open')).toMatchObject({ ok: true })
    }
    // It has done its part by the time the teams begin.
    hackathon(now, { status: 'registration_open' })
    expect(await next('in_progress')).toMatchObject({ ok: true })
    // An old page of a hackathon that a colleague has started: other dates would not help
    hackathon(now, { status: 'in_progress', starts_at: now })
    db.rpc.mockReturnValue(refused('invalid_transition'))
    expect(keyOf(await next('registration_open'))).toBe('errors.invalid_transition')
  })

  it('never finishes a hackathon (P7 does)', async () => {
    expect(await next('finished')).toMatchObject({ ok: false })
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('passes a refusal on', async () => {
    database({ 'hackathons select': { data: { status: 'judging' } } })
    db.rpc.mockReturnValue(refused('invalid_transition'))
    expect(keyOf(await next('in_progress'))).toBe('errors.invalid_transition')
    expect(refresh).toHaveBeenCalledOnce()
  })
})

describe('the place of a team', () => {
  const place = { hackathonId: id, teamId: team }
  beforeEach(() => {
    viewer = student
  })

  it('registers the team and counts its size', async () => {
    database({ 'hackathons select': { data: { school_id: school } }, 'team_members select': { count: 3 } })
    db.rpc.mockReturnValue({ data: 'row' })
    expect(await a.registerTeam(place)).toEqual({ ok: true, data: undefined })
    expect(db.rpc.mock.calls).toEqual([['register_hackathon_team', { p_hackathon_id: id, p_team_id: team }]])
    expect(track.mock.calls[0]!.slice(0, 2)).toEqual(['hackathon_action', { action: 'team_registered', team_size: 3 }])
    expect(flushTelegram).toHaveBeenCalledOnce()
  })

  it('answers a second tap without counting it', async () => {
    database({ 'hackathon_teams select': { data: { hackathon_id: id } } })
    expect(await a.registerTeam(place)).toMatchObject({ ok: true })
    expect(db.rpc).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
  })

  it('leaves the hackathon of another school to its students', async () => {
    database({ 'hackathons select': { data: { school_id: 'another' } } })
    expect(keyOf(await a.registerTeam(place))).toBe('errors.hackathon_not_open_to_team')
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('passes every refusal on', async () => {
    database({ 'hackathons select': { data: { school_id: school } } })
    const reasons = [
      'registration_closed',
      'team_size_out_of_range',
      'team_already_registered',
      'member_in_another_team',
      'hackathon_full',
    ]
    for (const reason of reasons) {
      db.rpc.mockReturnValue(refused(reason))
      expect(keyOf(await a.registerTeam(place))).toBe(`errors.${reason}`)
    }
    expect(refresh).toHaveBeenCalledTimes(reasons.length)
    expect(track).not.toHaveBeenCalled()
  })

  it('takes the registration back while it is open', async () => {
    const answer = (deleted: object[], status: string | null = null) =>
      database({
        'hackathon_teams delete': { data: deleted },
        'hackathon_teams select': { data: status && { hackathons: { status } } },
      })
    answer([{ team_id: team }])
    expect(await a.unregisterTeam(place)).toMatchObject({ ok: true })
    expect(db.writes()[0]!.filters).toEqual({ hackathon_id: id, team_id: team })
    answer([]) // an earlier tap
    expect(await a.unregisterTeam(place)).toMatchObject({ ok: true })
    answer([], 'in_progress')
    expect(keyOf(await a.unregisterTeam(place))).toBe('errors.registration_closed')
    answer([], 'registration_open') // not a lead
    expect(keyOf(await a.unregisterTeam(place))).toBe('errors.forbidden')
  })
})

const running = {
  title: 'BINOM Hack',
  status: 'in_progress',
  submission_deadline: '2026-12-21T11:00:00+00:00',
  ends_at: '2026-12-21T13:00:00+00:00',
}
const people = [
  { user_id: mate, is_lead: true },
  { user_id: me, is_lead: false },
]
const placed = (change: object = {}, hackathon: object = {}) => ({
  data: {
    hackathons: { ...running, ...hackathon },
    teams: { name: 'Eco Coders', owner_id: mate, team_members: people },
    ...change,
  },
})
/** What `hackathon_submissions` says once the team has handed in; the place itself does not tell (N5). */
const handedIn = (work_id: string | null = work): Answer => ({
  data: [{ team_id: team, work_id, submitted_at: '2026-12-10T04:00:00Z' }],
})
const unknown: Answer = { error: { code: '57014', message: 'canceling statement due to statement timeout' } }

describe('ensureMaterialsWork', () => {
  const ensure = () => a.ensureMaterialsWork({ hackathonId: id, teamId: team })
  beforeEach(() => {
    viewer = student
    getWorkForm.mockImplementation(async (_viewer, which) => ({ values: which }))
  })

  it('opens the work that the team has already', async () => {
    database({ 'hackathon_teams select': placed(), 'works select': { data: { id: work } } })
    expect(await ensure()).toEqual({ ok: true, data: { workId: work, form: { values: { id: work } } } })
    expect(getWorkForm).toHaveBeenCalledWith(viewer, { id: work }, 'kk')
    expect(written()).toEqual([])
    expect(refresh).not.toHaveBeenCalled()
  })

  it('makes the first one, never anonymous', async () => {
    const signatures = [
      ['anonymous', 'pseudonym'],
      ['pseudonym', 'pseudonym'],
      ['name', 'name'],
      [undefined, 'pseudonym'],
    ]
    for (const [preset, expected] of signatures) {
      db.queries.length = 0
      database({
        'hackathon_teams select': placed(),
        'works select': [{ data: null }, { data: { id: work } }],
        'works insert': { data: { id: work } },
        'profile_private select': { data: preset && { author_display_default: preset } },
      })
      expect(await ensure()).toMatchObject({ ok: true, data: { workId: work } })
      expect(db.writes()).toMatchObject([{ op: 'insert' }])
      expect(db.writes()[0]!.values).toEqual({
        type: 'project',
        title: 'BINOM Hack', // without the team: next to a pseudonym its name would say who is behind it (N5)
        team_id: team,
        hackathon_id: id,
        visibility: 'school',
        author_display: expected,
      })
    }
  })

  it('keeps one work when two members open it at once', async () => {
    database({
      'hackathon_teams select': placed(),
      'works select': [{ data: null }, { data: { id: work } }],
      'works insert': { data: { id: work2 } },
      'works delete': { data: null },
    })
    expect(await ensure()).toMatchObject({ ok: true, data: { workId: work } })
    expect(db.writes()).toMatchObject([{ op: 'insert' }, { op: 'delete', filters: { id: work2 } }])
  })

  it('refuses outsiders and what is no longer taken', async () => {
    const outsider = { teams: { name: 'x', owner_id: mate, team_members: people.slice(0, 1) } }
    const refusals: [Answer, string, Answer?][] = [
      [{ data: null }, 'errors.team_not_registered'],
      [placed(outsider), 'errors.forbidden'],
      [placed(), 'errors.submission_closed', handedIn()],
      [placed(), 'errors.submission_closed', handedIn(null)], // the work is deleted, and it counts all the same
      [placed({}, { submission_deadline: '2026-12-10T04:59:59Z' }), 'errors.submission_closed'],
      [placed({}, { submission_deadline: null, ends_at: '2026-12-10T04:59:59Z' }), 'errors.submission_closed'],
      [placed({}, { status: 'registration_open' }), 'errors.submission_closed'],
      [placed({}, { status: 'judging' }), 'errors.submission_closed'],
    ]
    for (const [answer, key, sent] of refusals) {
      database({ 'hackathon_teams select': answer, 'works select': { data: { id: work } } })
      db.rpc.mockReturnValue(sent)
      expect(keyOf(await ensure())).toBe(key)
    }
    expect(written()).toEqual([])
    expect(refresh).toHaveBeenCalledTimes(refusals.length)
  })

  it('makes no draft while it is not known whether the team has handed in', async () => {
    database({ 'hackathon_teams select': placed(), 'works select': { data: null } })
    db.rpc.mockReturnValue(unknown)
    expect(await ensure()).toMatchObject({ ok: false })
    expect(written()).toEqual([])
  })
})

describe('submitFinalMaterials', () => {
  const version = '2026-12-10T04:59:00.123456+00:00'
  const submit = (noSurnameConfirmed = true) =>
    a.submitFinalMaterials({ hackathonId: id, teamId: team, workId: work, version, noSurnameConfirmed })
  const ready = {
    author_id: me,
    status: 'draft',
    updated_at: version,
    body: 'я'.repeat(100),
    links: [],
    author_display: 'pseudonym',
    work_files: [{ id: 'f' }],
  }
  const lead = { teams: { name: 'Eco Coders', owner_id: me, team_members: people } }
  const stored = (change: object = {}, place: Answer = placed(lead)) =>
    database({ 'hackathon_teams select': place, 'works select': { data: { ...ready, ...change } } })
  /** By function; a list is used up from the front, its last answer stays. */
  const answers = (given: Record<string, Answer | Answer[]>) => {
    const left = Object.fromEntries(Object.entries(given).map(([name, v]) => [name, Array.isArray(v) ? [...v] : v]))
    db.rpc.mockImplementation((name) => {
      const found = left[name]
      return Array.isArray(found) ? (found.length > 1 ? found.shift() : found[0]) : found
    })
  }

  beforeEach(() => {
    viewer = student
  })

  it('submits the work, then hands it in, and counts it', async () => {
    stored()
    expect(await submit()).toEqual({ ok: true, data: undefined })
    expect(db.rpc.mock.calls).toEqual([
      ['hackathon_submissions', { p_hackathon_id: id }],
      ['submit_work', { p_work_id: work }],
      ['submit_hackathon_materials', { p_hackathon_id: id, p_team_id: team, p_work_id: work }],
    ])
    expect(track.mock.calls[0]!.slice(0, 2)).toEqual(['hackathon_action', { action: 'final_submitted', team_size: 2 }])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('hands in nothing that the lead has not seen', async () => {
    stored({ updated_at: '2026-12-10T04:59:30+00:00', body: null })
    expect(errorOf(await submit())).toEqual({ key: 'projects.builder.draftChanged' })
    expect(refresh).toHaveBeenCalledOnce()
    expect(called()).toEqual([])
  })

  it('only hands in what was sent for review before', async () => {
    stored({ status: 'submitted', updated_at: '2026-12-10T04:59:30+00:00' }) // nobody can change its text any more
    expect(await submit()).toMatchObject({ ok: true })
    expect(called()).toEqual(['submit_hackathon_materials'])
  })

  it('gives the work back to the team when handing in fails', async () => {
    stored()
    answers({ submit_hackathon_materials: refused('submission_closed') })
    expect(keyOf(await submit())).toBe('errors.submission_closed')
    expect(called()).toEqual(['submit_work', 'submit_hackathon_materials', 'withdraw_work'])
    expect(track).not.toHaveBeenCalled()

    // What somebody had sent before stays sent.
    db.rpc.mockClear()
    stored({ status: 'reviewed' })
    expect(keyOf(await submit())).toBe('errors.submission_closed')
    expect(called()).toEqual(['submit_hackathon_materials'])
  })

  it('says it and reads the page again when a teammate takes the work back in that moment', async () => {
    stored()
    answers({ submit_hackathon_materials: refused('invalid_transition'), withdraw_work: refused('not_withdrawable') })
    expect(keyOf(await submit())).toBe('errors.invalid_transition')
    expect(refresh).toHaveBeenCalledOnce()
    expect(track).not.toHaveBeenCalled()
  })

  describe('somebody else was a moment faster', () => {
    const row = (status: string): Answer => ({ data: { ...ready, status } })

    it('hands in what a teammate has just sent for review', async () => {
      database({
        'hackathon_teams select': placed(lead),
        'works select': [row('draft'), row('submitted')],
      })
      answers({ submit_work: refused('forbidden', '42501') })
      expect(await submit()).toEqual({ ok: true, data: undefined })
      expect(called()).toEqual(['submit_work', 'submit_hackathon_materials'])
      expect(track).toHaveBeenCalledOnce()
    })

    it('answers the slower of two leads like a second tap', async () => {
      database({
        'hackathon_teams select': placed(lead),
        'works select': [row('draft'), row('submitted')],
      })
      answers({
        submit_work: refused('forbidden', '42501'),
        hackathon_submissions: [{ data: [] }, handedIn()],
      })
      expect(await submit()).toEqual({ ok: true, data: undefined })
      expect(called()).toEqual(['submit_work'])
      expect(track).not.toHaveBeenCalled()
    })

    it('keeps a true refusal, and never tries more than once more', async () => {
      stored()
      answers({ submit_work: refused('forbidden', '42501') })
      expect(keyOf(await submit())).toBe('errors.forbidden')
      expect(called()).toEqual(['submit_work'])

      db.rpc.mockClear()
      database({
        'hackathon_teams select': placed(lead),
        'works select': [row('draft'), row('submitted'), row('draft'), row('submitted')],
      })
      expect(keyOf(await submit())).toBe('errors.forbidden')
      expect(called()).toEqual(['submit_work', 'submit_work'])
    })
  })

  it('knows that it is done when only the answer got lost', async () => {
    stored()
    answers({
      submit_hackathon_materials: refused('fetch failed', ''),
      withdraw_work: refused('not_withdrawable'),
      hackathon_submissions: [{ data: [] }, handedIn()],
    })
    expect(await submit()).toMatchObject({ ok: true })
    expect(track).toHaveBeenCalledOnce()

    // The next tap: everything is there already, and it was counted.
    db.rpc.mockClear()
    expect(await submit()).toMatchObject({ ok: true })
    expect(called()).toEqual([])
    expect(track).toHaveBeenCalledOnce()

    // Another work, or one that is deleted by now: the team hands in once.
    for (const other of [work2, null]) {
      answers({ hackathon_submissions: handedIn(other) })
      expect(keyOf(await submit())).toBe('errors.submission_closed')
    }
  })

  it('locks nothing while it is not known whether the team has handed in', async () => {
    stored()
    answers({ hackathon_submissions: unknown })
    expect(await submit()).toMatchObject({ ok: false })
    expect(called()).toEqual([])
  })

  it('checks everything again before the work is locked', async () => {
    const cases: [object, string, string, boolean?][] = [
      [{ body: 'я'.repeat(99) }, 'errors.description_too_short', 'description'],
      [{ body: null }, 'errors.description_too_short', 'description'],
      [{ work_files: [] }, 'errors.file_or_link_required', 'files'],
      [{ work_files: [], links: [{ url: 'http://example.kz' }] }, 'errors.file_or_link_required', 'files'],
      [{}, 'projects.builder.noSurnameRequired', 'noSurname', false],
    ]
    for (const [change, key, field, confirmed] of cases) {
      stored(change)
      expect(errorOf(await submit(confirmed ?? true)), field).toMatchObject({ key, field })
    }
    expect(called()).toEqual([])

    for (const change of [{ author_display: 'name' }, { work_files: [], links: [{ url: 'https://example.kz' }] }]) {
      stored(change)
      expect(await submit(false)).toMatchObject({ ok: true })
    }
  })

  it('is for the lead of the registered team, with the work of that team, in time', async () => {
    const refusals: [Answer, object | null, string][] = [
      [{ data: null }, ready, 'errors.team_not_registered'],
      [placed(), ready, 'errors.forbidden'],
      [placed(lead, { status: 'judging' }), ready, 'errors.submission_closed'],
      [placed(lead, { submission_deadline: '2026-12-10T04:59:59Z' }), ready, 'errors.submission_closed'],
      [placed(lead), null, 'errors.work_must_belong_to_team'],
    ]
    for (const [place, row, key] of refusals) {
      database({ 'hackathon_teams select': place, 'works select': { data: row } })
      expect(keyOf(await submit())).toBe(key)
    }
    expect(called()).toEqual([])
    // A second lead may hand in too.
    stored({}, placed({ teams: { name: 'x', owner_id: mate, team_members: [{ user_id: me, is_lead: true }] } }))
    expect(await submit()).toMatchObject({ ok: true })
  })
})
