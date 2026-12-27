// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, maxDuration, POST, runtime } from '@/app/api/cron/tick/route'

const { runTick, createAdminClient, recordServerError } = vi.hoisted(() => ({
  runTick: vi.fn(async () => ({ ran: ['keepalive'], skipped: ['digest'], failed: [] as string[] })),
  createAdminClient: vi.fn(() => ({})),
  recordServerError: vi.fn(async () => {}),
}))
vi.mock('@/features/jobs/tick', () => ({ runTick }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient }))
vi.mock('@/features/analytics/errors', () => ({ recordServerError }))

const SECRET = 'not-a-real-secret-for-tests'
const call = (authorization?: string, url = 'http://localhost/api/cron/tick') =>
  new Request(url, { headers: authorization === undefined ? {} : { authorization } })

beforeEach(() => vi.stubEnv('CRON_SECRET', SECRET))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('who may start a tick', () => {
  it.each([
    ['nothing', undefined],
    ['an empty header', ''],
    ['no bearer', SECRET],
    ['another secret', 'Bearer not-a-real-secret-for-testz'],
    ['the beginning of it', `Bearer ${SECRET.slice(0, -1)}`],
    ['more than it', `Bearer ${SECRET}!`],
    ['another case', `bearer ${SECRET}`],
  ])('nobody with %s', async (_, header) => {
    for (const handler of [GET, POST]) {
      const response = await handler(call(header))
      expect(response.status).toBe(401)
      expect(await response.text()).toBe('{"ok":false}') // nothing about secrets or tasks
    }
    expect(createAdminClient).not.toHaveBeenCalled()
    expect(runTick).not.toHaveBeenCalled()
  })

  it.each(['', undefined])('nobody at all without a secret (%j)', async (secret) => {
    vi.stubEnv('CRON_SECRET', secret)
    for (const header of [undefined, 'Bearer ', 'Bearer undefined', `Bearer ${SECRET}`]) {
      const response = await GET(call(header))
      expect(response.status).toBe(401)
      expect(await response.text()).toBe('{"ok":false}')
    }
    expect(runTick).not.toHaveBeenCalled()
  })

  it.each([
    ['the schedule', GET, ''],
    ['the crons', GET, '?slot=morning'],
    ['a call by hand', POST, ''],
  ])('%s with the secret', async (_, handler, query) => {
    const response = await handler(call(`Bearer ${SECRET}`, `http://localhost/api/cron/tick${query}`))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, ran: ['keepalive'], skipped: ['digest'], failed: [] })
    expect(recordServerError).not.toHaveBeenCalled()
  })
})

it('answers 500 when a task has failed, names it, and has it counted on /admin', async () => {
  runTick.mockResolvedValueOnce({ ran: ['keepalive'], skipped: [], failed: ['orphans'] })
  const response = await GET(call(`Bearer ${SECRET}`))
  expect(response.status).toBe(500)
  expect(await response.json()).toEqual({ ok: false, ran: ['keepalive'], skipped: [], failed: ['orphans'] })
  expect(recordServerError.mock.calls).toEqual([[null, { routePath: '/api/cron/tick/route', routeType: 'route' }]])
})

it('gives the tick no bot when there is no token, or none of the known form', async () => {
  for (const token of ['', 'replace-me', '123:short']) {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', token)
    await GET(call(`Bearer ${SECRET}`))
  }
  for (const call of runTick.mock.calls) expect(call).toEqual([{ db: {}, api: null }])
  expect(runTick).toHaveBeenCalledTimes(3)
})

it('has the time and the runtime it needs', () => {
  expect([runtime, maxDuration]).toEqual(['nodejs', 300])
})

it('stands where vercel.json calls it, with a method it answers', () => {
  const { crons, schedules } = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
    crons: { path: string }[]
    schedules: Record<string, { path: string; requestMethod: string }>
  }
  const paths = [...crons, ...Object.values(schedules)].map(({ path }) => path.split('?')[0])
  expect(new Set(paths)).toEqual(new Set(['/api/cron/tick']))
  expect(existsSync(`src/app${paths[0]}/route.ts`)).toBe(true)
  expect(schedules.tick?.requestMethod).toBe('GET')
})
