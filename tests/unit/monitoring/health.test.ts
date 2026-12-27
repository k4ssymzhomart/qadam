// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Health } from '@/features/admin/health'

// The health card of /admin (P7 §6, P7-S20).
let rpc: () => Promise<{ data: unknown; error: { code: string } | null }>
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: (name: string) => asked(name) }) }))
const asked = vi.fn((name: string) => (name === 'admin_health' ? rpc() : Promise.reject(new Error(name))))
const tick = { RETENTION_IN_TICK: false }
vi.mock('@/features/admin/tick-config', () => ({
  get RETENTION_IN_TICK() {
    return tick.RETENTION_IN_TICK
  },
}))
const { getHealth } = await import('@/features/admin/health')

const NOW = '2026-12-27T15:00:00.123456+00:00'
const TOKEN = `1000000001:${'fake-token-of-a-test_'.repeat(2)}`
const ago = (hours: number, ms = 0) => new Date(Date.parse(NOW) - hours * 3_600_000 - ms).toISOString()
const DAILY = ['keepalive', 'account_deletion', 'orphans', 'staff_nudges', 'evening']
const numbers = () => ({
  server_time: NOW,
  jobs: {
    ...Object.fromEntries(DAILY.map((task) => [task, ago(5)])),
    digest: ago(100),
    telegram_flush: ago(0),
    reminders_2h: ago(0),
    task_of_tomorrow: ago(900),
  } as Record<string, string>,
  telegram: { linked: 41, blocked: 2, pending: 3, failed_24h: 1, last_bot_activity: ago(1) as string | null },
  errors_24h: 20,
  storage_bytes: 700 * 1024 * 1024 - 1,
})
const webhook = (result: object) => Response.json({ ok: true, result: { pending_update_count: 0, ...result } })

const ask = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
const logged = vi.fn()
beforeEach(() => {
  rpc = async () => ({ data: numbers(), error: null })
  tick.RETENTION_IN_TICK = false
  asked.mockClear()
  logged.mockClear()
  ask.mockReset().mockImplementation(async () => webhook({ url: 'https://qadam.test/api/telegram/webhook' }))
  vi.stubGlobal('fetch', ask)
  vi.stubEnv('TELEGRAM_BOT_TOKEN', TOKEN)
  for (const level of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, level).mockImplementation(logged)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
const health = async () => (await getHealth())!
const late = ({ jobs }: Health) => jobs.filter((job) => job.late).map((job) => job.task)

describe('the numbers of the database', () => {
  it('a good day: the tasks in their order, nothing to look at', async () => {
    const found = await health()
    expect(found.jobs.map((job) => job.task)).toEqual([
      'keepalive',
      'telegram_flush',
      'account_deletion',
      'orphans',
      'staff_nudges',
      'evening',
      'reminders_2h',
      'digest',
    ])
    expect(found.warning).toBe(false)
    expect(found.telegram).toEqual({
      linked: 41,
      blocked: 2,
      pending: 3,
      failed24h: 1,
      lastBotActivity: numbers().telegram.last_bot_activity,
    })
    expect(found.errors).toEqual({ count: 20, many: false })
    expect(found.storage).toEqual({ bytes: 734003199, much: false })
  })

  it.each(DAILY)('%s is late after 26 hours, by the clock of the database', async (task) => {
    const data = numbers()
    rpc = async () => ({ data, error: null })
    data.jobs[task] = ago(26)
    expect(late(await health())).toEqual([])
    data.jobs[task] = ago(26, 1)
    const found = await health()
    expect(late(found)).toEqual([task])
    expect(found.warning).toBe(true)
    delete data.jobs[task] // never
    expect((await health()).jobs.find((job) => job.task === task)).toEqual({ task, lastRunAt: null, late: true })
  })

  it.each(['telegram_flush', 'reminders_2h', 'digest'])('%s has no day of its own and is never late', async (task) => {
    const data = numbers()
    rpc = async () => ({ data, error: null })
    data.jobs[task] = ago(24 * 30)
    expect(await health()).toMatchObject({ warning: false })
    delete data.jobs[task]
    expect((await health()).jobs.find((job) => job.task === task)).toEqual({ task, lastRunAt: null, late: false })
  })

  it('shows the clean-up of old data only where the tick does it', async () => {
    tick.RETENTION_IN_TICK = true
    const found = await health()
    expect(found.jobs[3]).toEqual({ task: 'retention', lastRunAt: null, late: true })
  })

  it('before the first run of anything', async () => {
    rpc = async () => ({
      data: { ...numbers(), jobs: {}, telegram: { ...numbers().telegram, last_bot_activity: null } },
      error: null,
    })
    const found = await health()
    expect(late(found)).toEqual(DAILY)
    expect(found.telegram.lastBotActivity).toBeNull()
  })

  it('more than 20 errors a day, or 700 MB of files, need a look', async () => {
    rpc = async () => ({ data: { ...numbers(), errors_24h: 21 }, error: null })
    expect(await health()).toMatchObject({ warning: true, errors: { count: 21, many: true } })
    rpc = async () => ({ data: { ...numbers(), storage_bytes: 700 * 1024 * 1024 }, error: null })
    expect(await health()).toMatchObject({ warning: true, storage: { much: true } })
  })

  it.each([
    ['a stranger is refused', { data: null, error: { code: '42501' } }, '42501'],
    ['the database cannot be reached', { data: null, error: { code: '' } }, 'no answer'],
    ['the answer has another shape', { data: { jobs: null }, error: null }, 'unexpected answer'],
    ['the answer is empty', { data: null, error: null }, 'unexpected answer'],
  ])('%s: unavailable, and Telegram is not asked', async (_, reply, said) => {
    rpc = async () => reply
    await expect(getHealth()).resolves.toBeNull()
    expect(logged.mock.calls).toEqual([[`[health] admin_health: ${said}`]])
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('the webhook of the bot', () => {
  it.each([[undefined], [''], ['123456:replace-me'], ['test']])(
    'no token (%s): off, nothing is asked',
    async (token) => {
      vi.stubEnv('TELEGRAM_BOT_TOKEN', token)
      const found = await health()
      expect(found.webhook).toEqual({ state: 'off' })
      expect(found.warning).toBe(false)
      expect(ask).not.toHaveBeenCalled()
    },
  )

  it('is asked once, with a limit of three seconds and past every cache', async () => {
    const limit = vi.spyOn(AbortSignal, 'timeout')
    ask.mockImplementation(async () =>
      webhook({ url: 'https://qadam.test/api/telegram/webhook', pending_update_count: 4, last_error_date: 1766839500 }),
    )
    expect((await health()).webhook).toEqual({
      state: 'set',
      pendingUpdates: 4,
      lastErrorAt: '2025-12-27T12:45:00.000Z',
    })
    expect(ask).toHaveBeenCalledTimes(1)
    expect(ask.mock.calls[0]![0]).toBe(`https://api.telegram.org/bot${TOKEN}/getWebhookInfo`)
    expect(ask.mock.calls[0]![1]).toMatchObject({ cache: 'no-store', signal: limit.mock.results[0]!.value as object })
    expect(limit).toHaveBeenCalledWith(3000)
  })

  it('without an error so far', async () => {
    expect((await health()).webhook).toEqual({ state: 'set', pendingUpdates: 0, lastErrorAt: null })
  })

  it('a bot that Telegram cannot reach needs a look', async () => {
    ask.mockImplementation(async () => webhook({ url: '' }))
    expect(await health()).toMatchObject({ warning: true, webhook: { state: 'missing' } })
  })

  it('a Telegram that never answers costs the time limit, not the card', async () => {
    const limit = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)
    ask.mockImplementation(
      (_, { signal }) =>
        new Promise((_resolve, reject) => signal!.addEventListener('abort', () => reject(new Error()))),
    )
    const waiting = health()
    setTimeout(() => limit.abort(), 10)
    expect(await waiting).toMatchObject({ warning: false, webhook: { state: 'unavailable' }, errors: { count: 20 } })
  })

  it.each([
    [
      'refuses the token',
      () => Response.json({ ok: false, error_code: 401, description: 'Unauthorized' }, { status: 401 }),
    ],
    ['answers with a page', () => new Response('<html>502</html>', { status: 502 })],
    ['answers with something else', () => Response.json({ ok: true, result: { url: 7 } })],
    ['names an impossible day', () => webhook({ url: 'https://qadam.test', last_error_date: 1e300 })],
    [
      'cannot be reached',
      () => {
        throw new TypeError(`fetch failed https://api.telegram.org/bot${TOKEN}/getWebhookInfo`)
      },
    ],
  ])('%s: unavailable, and the token stays out of the log', async (_, reply) => {
    ask.mockImplementation(async () => reply())
    expect((await health()).webhook).toEqual({ state: 'unavailable' })
    expect(JSON.stringify(logged.mock.calls)).not.toContain('fake-token')
    expect(JSON.stringify(await health())).not.toContain('fake-token')
  })
})
