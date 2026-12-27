// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Db } from '@/features/jobs/job'
import { runTick, TASKS, type Task } from '@/features/jobs/tick'

const flushTelegram = vi.hoisted(() => vi.fn(async () => ({ sent: 0, failed: 0 })))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
const written = vi.hoisted(() => {
  const order: string[] = []
  const write = (name: string) => vi.fn(async () => order.push(name))
  return { order, students: write('students'), staff: write('staff'), forYou: write('for you') }
})
vi.mock('@/features/jobs/digest', () => ({ sendStudentDigests: written.students, sendStaffDigests: written.staff }))
vi.mock('@/features/jobs/batched', async (original) => ({
  ...(await original<typeof import('@/features/jobs/batched')>()),
  sendBatchedRows: written.forYou,
}))

const at = (time: string, day = '2026-12-26') => new Date(`${day}T${time}+05:00`)

/** `claim_job` as the database answers it, with a clock of its own */
function fakeDb(now: () => Date = () => at('12:00')) {
  const runs = new Map<string, number>()
  const every: Record<string, number> = { minute: 1, minutes: 1, hours: 60, days: 1440 }
  const claim = vi.fn((task: string, interval: string) => {
    const [n, unit] = interval.split(' ')
    const last = runs.get(task)
    if (last !== undefined && last > now().getTime() - Number(n) * every[unit!]! * 60_000) return false
    runs.set(task, now().getTime())
    return true
  })
  const rpc = async (_: string, args: { p_task: string; p_every: string }) => ({
    data: claim(args.p_task, args.p_every),
    error: null as null | { code: string },
  })
  return { db: { rpc } as unknown as Db, rpc, claim }
}
const task = (name: string, run: Task['run'] = async () => {}, more: Partial<Task> = {}): Task => ({
  name,
  every: '20 hours',
  gate: () => true,
  run,
  ...more,
})

const log = vi.spyOn(console, 'error').mockImplementation(() => {})
beforeEach(() => {
  log.mockClear()
  flushTelegram.mockClear()
})

describe('one tick', () => {
  it('goes on after a task that fails, and names it', async () => {
    const run = vi.fn(async () => {})
    const broken = async () => {
      throw new Error('duty.works: 57014')
    }
    const result = await runTick({ db: fakeDb().db, api: null, tasks: [task('a', broken), task('b', run)] })
    expect(result).toEqual({ ran: ['b'], skipped: [], failed: ['a'] })
    expect(run).toHaveBeenCalledOnce()
    expect(log.mock.calls[0]).toEqual([{ scope: 'tick', part: 'a', error: 'duty.works: 57014' }])
  })

  it('gives a failed task one more chance, after all the others', async () => {
    const order: string[] = []
    const once = async () => {
      order.push('a')
      if (order.length === 1) throw new Error('blip')
    }
    const tasks = [task('a', once), task('b', async () => order.push('b'))]
    expect(await runTick({ db: fakeDb().db, api: null, tasks })).toEqual({ ran: ['b', 'a'], skipped: [], failed: [] })
    expect(order).toEqual(['a', 'b', 'a'])
  })

  it('does nothing twice when two ticks run at once', async () => {
    const run = vi.fn(async () => {})
    const { db } = fakeDb()
    const tick = () => runTick({ db, api: null, tasks: [task('a', run), task('b', run)] })
    const results = await Promise.all([tick(), tick()])
    expect(run).toHaveBeenCalledTimes(2)
    expect(results.flatMap((result) => result.ran).sort()).toEqual(['a', 'b'])
    expect(results.flatMap((result) => result.skipped).sort()).toEqual(['a', 'b'])
  })

  it('claims nothing behind a closed gate, so the task still runs when it opens', async () => {
    let now = at('07:59')
    const { db, claim } = fakeDb(() => now)
    const tick = () => runTick({ db, api: null, clock: () => now })
    const early = await tick()
    expect(early.skipped).toContain('staff_nudges')
    expect(claim.mock.calls.map(([name]) => name)).toEqual(['keepalive', 'account_deletion', 'orphans'])
    now = at('08:00')
    await tick()
    expect(claim.mock.calls.map(([name]) => name)).toContain('staff_nudges')
  })

  it('goes on when the database does not answer a claim', async () => {
    const { db, rpc } = fakeDb()
    const failing = { rpc: vi.fn(rpc).mockResolvedValueOnce({ data: null as never, error: { code: '57014' } }) }
    const result = await runTick({ db: { ...db, ...failing } as never, api: null, tasks: [task('a'), task('b')] })
    expect(result).toEqual({ ran: ['b'], skipped: [], failed: ['a'] })
  })

  it('begins nothing that would not end in time, and claims it neither', async () => {
    const elapsed = vi.spyOn(performance, 'now')
    const { db, claim } = fakeDb()
    let ms = 0
    elapsed.mockImplementation(() => ms)
    const slow = task('slow', async () => {
      ms = 201_000
    })
    expect(await runTick({ db, api: null, tasks: [slow, task('later')] })).toEqual({
      ran: ['slow'],
      skipped: ['later'],
      failed: [],
    })
    expect(claim).toHaveBeenCalledOnce()
    expect(flushTelegram).not.toHaveBeenCalled()
    elapsed.mockRestore()
  })
})

describe('the last flush', () => {
  const tick = (time: string, tasks = [task('a')]) =>
    runTick({ db: fakeDb().db, api: null, clock: () => at(time), tasks })

  it('sends what the tasks have written, for a minute at most', async () => {
    await tick('12:00')
    expect(flushTelegram.mock.calls).toEqual([[{ budgetMs: 60_000 }]])
  })
  it('keeps the quiet hours', async () => {
    await tick('07:59')
    await tick('22:00')
    expect(flushTelegram).not.toHaveBeenCalled()
  })
  it('is left out when no task had its turn', async () => {
    await tick('12:00', [task('a', undefined, { gate: () => false })])
    expect(flushTelegram).not.toHaveBeenCalled()
  })
  it('is named when it fails', async () => {
    flushTelegram.mockRejectedValueOnce(new Error('no'))
    expect(await tick('12:00')).toEqual({ ran: ['a'], skipped: [], failed: ['telegram_flush'] })
  })
})

describe('the tasks', () => {
  it('stand in the order of the specification, each with its interval', () => {
    expect(TASKS.map(({ name, every }) => `${name} ${every}`)).toEqual([
      'keepalive 1 minute',
      'telegram_flush 1 minute',
      'account_deletion 20 hours',
      'retention 20 hours',
      'orphans 20 hours',
      'staff_nudges 20 hours',
      'evening 20 hours',
      'reminders_2h 10 minutes',
      'digest 6 days',
    ])
    for (const { name } of TASKS) expect(name).toMatch(/^[a-z0-9_]{1,40}$/) // what claim_job takes
  })

  it.each([
    ['2026-12-26', '07:59', ['keepalive', 'account_deletion', 'orphans']],
    ['2026-12-26', '08:00', ['telegram_flush', 'staff_nudges', 'reminders_2h']],
    ['2026-12-26', '17:59', ['telegram_flush', 'staff_nudges', 'reminders_2h']],
    ['2026-12-26', '18:00', ['telegram_flush', 'staff_nudges', 'evening', 'reminders_2h']],
    ['2026-12-27', '18:00', ['telegram_flush', 'staff_nudges', 'evening', 'reminders_2h', 'digest']],
    ['2026-12-27', '21:59', ['telegram_flush', 'staff_nudges', 'evening', 'reminders_2h', 'digest']],
    ['2026-12-27', '22:00', ['keepalive', 'account_deletion', 'orphans']],
  ])('%s %s', async (day, time, expected) => {
    const run = vi.fn(async () => {})
    const { ran } = await runTick({
      db: fakeDb().db,
      api: null,
      clock: () => at(time, day),
      tasks: TASKS.map((one) => ({ ...one, run })),
    })
    const always = ['keepalive', 'account_deletion', 'orphans']
    expect(ran.filter((name) => !always.includes(name))).toEqual(expected.filter((name) => !always.includes(name)))
    expect(ran).toEqual(expect.arrayContaining(always))
  })
})

// docs/01 §10.1 rule 4: whoever may still get the digest does not get «Для тебя» before it
describe('Sunday evening', () => {
  const digest = TASKS.filter(({ name }) => name === 'digest')
  const tick = () => runTick({ db: fakeDb().db, api: null, clock: () => at('18:00', '2026-12-27'), tasks: digest })
  beforeEach(() => {
    written.order.length = 0
  })

  it('«Для тебя» follows after the digests of the students', async () => {
    expect((await tick()).failed).toEqual([])
    expect(written.order).toEqual(['students', 'for you', 'staff'])
  })

  it('it waits for the second try when the first one fails, and the staff does not', async () => {
    written.students.mockRejectedValueOnce(new Error('digest.news: 57014'))
    expect((await tick()).failed).toEqual([])
    expect(written.order).toEqual(['staff', 'students', 'for you', 'staff'])
  })

  it('it is not sent at all when there are no digests that evening', async () => {
    written.students.mockRejectedValueOnce(new Error('no')).mockRejectedValueOnce(new Error('no'))
    expect((await tick()).failed).toEqual(['digest'])
    expect(written.order).toEqual(['staff', 'staff'])
  })
})
