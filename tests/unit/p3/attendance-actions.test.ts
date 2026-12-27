import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Server Actions behind the attendance list and the notifications (P3 §5.7).
type Answer = { data: unknown; error: { code: string; message: string } | null }
const id = '11111111-1111-4111-8111-111111111111'
const me = '22222222-2222-4222-8222-222222222222'
const viewer = { id: me, role: 'teacher', schoolId: id, grade: null, locale: 'ru' }

const rpc = vi.fn<(name: string, args: unknown) => Promise<Answer>>()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()
/** Every awaited query, with what was chained; the answers come in the same order. */
const queries: [method: string, ...args: unknown[]][][] = []
let answers: Answer[] = []

const from = (table: string) => {
  const calls: [string, ...unknown[]][] = [['from', table]]
  const run = async () => {
    queries.push(calls)
    return answers.shift() ?? { data: null, error: null }
  }
  const chain: Record<string, unknown> = {
    maybeSingle: run,
    then: (done: (v: Answer) => unknown, fail: (e: unknown) => unknown) => run().then(done, fail),
  }
  for (const method of ['select', 'update', 'eq', 'is', 'in', 'limit'])
    chain[method] = (...args: unknown[]) => {
      calls.push([method, ...args])
      return chain
    }
  return chain
}

vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer, requireUserId: async () => me }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc, from }) }))

const a = await import('@/features/attendance/actions')
const { markNotificationsRead } = await import('@/features/notifications/actions')

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ now: new Date('2026-12-20T05:00:00Z'), toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  rpc.mockResolvedValue({ data: null, error: null })
  queries.length = 0
  answers = []
})

describe('confirmAttendance', () => {
  it('counts the confirmation once and a certificate for each row', async () => {
    rpc.mockResolvedValue({
      data: [
        { hours: 3, capped: false },
        { hours: 3, capped: true },
        { hours: 0, capped: false },
      ],
      error: null,
    })
    answers = [{ data: { ends_at: '2026-12-19T01:00:00Z' }, error: null }]
    expect(await a.confirmAttendance({ initiativeId: id })).toEqual({ ok: true, data: { issued: 3, capped: 1 } })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('confirm_attendance', { p_initiative_id: id })
    expect(track.mock.calls.map((c) => c.slice(0, 2))).toEqual([
      ['participants_confirmed', { attended_bucket: '1-5', hours_total_bucket: '1-10', lag_hours_bucket: '24-71' }],
      ['certificate_issued', { kind: 'volunteer_hours' }],
      ['certificate_issued', { kind: 'volunteer_hours' }],
      ['certificate_issued', { kind: 'participation' }],
    ])
    expect(flushTelegram).toHaveBeenCalledOnce()
  })

  it('counts nothing on a second tap', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    expect(await a.confirmAttendance({ initiativeId: id })).toEqual({ ok: true, data: { issued: 0, capped: 0 } })
    expect(track).not.toHaveBeenCalled()
    expect(flushTelegram).not.toHaveBeenCalled()
  })

  it('passes a refusal on', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'forbidden' } })
    expect(await a.confirmAttendance({ initiativeId: id })).toMatchObject({ error: { key: 'errors.forbidden' } })
    expect(track).not.toHaveBeenCalled()
  })
})

describe('hours', () => {
  it('sends half hours with a reason', async () => {
    rpc.mockResolvedValue({ data: 1.5, error: null })
    const answered = await a.setSignupHours({ signupId: id, hours: 1.5, reason: ' Left  early ' })
    expect(answered).toEqual({ ok: true, data: { hours: 1.5 } })
    expect(rpc).toHaveBeenCalledWith('set_signup_hours', { p_signup_id: id, p_hours: 1.5, p_reason: 'Left early' })
    answers = [{ data: [], error: null }]
    await a.adjustHours({ signupId: id, hours: 2, note: 'Left early' })
    expect(rpc).toHaveBeenLastCalledWith('adjust_hours', { p_signup_id: id, p_hours: 2, p_note: 'Left early' })
  })

  it('does not change confirmed hours behind a certificate that is valid (P7 §0 item 15)', async () => {
    answers = [{ data: [{ code: 'QDM-7F3K-9X2M' }], error: null }]
    const correction = { signupId: id, hours: 2, note: 'Left early' }
    // An old page: a colleague has brought the certificate back meanwhile
    expect(await a.adjustHours(correction)).toMatchObject({ error: { key: 'errors.invalid_transition' } })
    expect(refresh).toHaveBeenCalledOnce()
    expect(queries[0]).toEqual([
      ['from', 'certificates'],
      ['select', 'code'],
      ['eq', 'signup_id', id],
      ['eq', 'status', 'issued'],
      ['limit', 1],
    ])
    answers = [{ data: null, error: { code: '57014', message: 'canceling statement' } }]
    expect((await a.adjustHours(correction)).ok).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('refuses other values before the database', async () => {
    for (const [hours, reason, field] of [
      [1.25, 'Left early', 'hours'],
      [25, 'Left early', 'hours'],
      [2, 'ab', 'reason'],
    ])
      expect(await a.setSignupHours({ signupId: id, hours, reason })).toEqual({
        ok: false,
        error: { key: 'errors.invalid_input', field },
      })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('raiseCapacity', () => {
  const read = (capacity: number | null) => ({ data: { capacity }, error: null })
  const lost = { data: [], error: null }
  const written = { data: [{ id }], error: null }
  const updates = () => queries.filter((q) => q[1]![0] === 'update')

  it('adds one place to the number it has read', async () => {
    answers = [read(10), written]
    expect(await a.raiseCapacity({ initiativeId: id })).toEqual({ ok: true, data: { capacity: 11 } })
    expect(updates()).toEqual([
      [
        ['from', 'initiatives'],
        ['update', { capacity: 11 }],
        ['eq', 'id', id],
        ['eq', 'capacity', 10],
        ['select', 'id'],
      ],
    ])
  })

  it('reads again when somebody else was faster', async () => {
    answers = [read(10), lost, read(11), written]
    expect(await a.raiseCapacity({ initiativeId: id })).toEqual({ ok: true, data: { capacity: 12 } })
  })

  it('gives up after one more attempt', async () => {
    answers = [read(10), lost, read(10), lost, read(10), written]
    expect(await a.raiseCapacity({ initiativeId: id })).toMatchObject({ error: { key: 'errors.forbidden' } })
    expect(updates()).toHaveLength(2)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('leaves an action without a limit alone', async () => {
    answers = [read(null)]
    expect(await a.raiseCapacity({ initiativeId: id })).toEqual({ ok: true, data: { capacity: null } })
    expect(updates()).toEqual([])
  })
})

describe('markNotificationsRead', () => {
  it('marks what was seen without redrawing the page', async () => {
    expect(await markNotificationsRead({ ids: [id] })).toEqual({ ok: true, data: undefined })
    expect(queries).toEqual([
      [
        ['from', 'notifications'],
        ['update', { read_at: '2026-12-20T05:00:00.000Z' }],
        ['eq', 'user_id', me],
        ['is', 'read_at', null],
        ['in', 'id', [id]],
      ],
    ])
    expect(refresh).not.toHaveBeenCalled()
  })

  it('marks all of them and redraws', async () => {
    await markNotificationsRead()
    expect(queries[0]!.map(([method]) => method)).toEqual(['from', 'update', 'eq', 'is'])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('has nothing to do for an empty list, and refuses anything but ids', async () => {
    expect(await markNotificationsRead({ ids: [] })).toMatchObject({ ok: true })
    expect(await markNotificationsRead({ ids: ['x'] })).toMatchObject({ ok: false })
    expect(queries).toEqual([])
  })
})
