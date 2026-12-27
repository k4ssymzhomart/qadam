// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { reportClientError as Report, trackClientEvent as TrackEvent } from '@/features/analytics/actions'

// reportClientError (P7 §5.5, §5.10) is open to everybody, so it is asked here with what a stranger would send.
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: 'kk' }) }),
  headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 (Linux; Android 15)', 'x-forwarded-for': '10.0.0.7' }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: () => {
    throw new Error('asks who the caller is')
  },
}))

type Call = { method: string; url: URL; body: { props: Record<string, unknown> } | null }
let calls: Call[] = []
let stored = 0 // rows of the last hour
let count: () => Response
const rows = () => calls.filter((call) => call.method === 'POST').map((call) => call.body!)

let reportClientError: typeof Report
let trackClientEvent: typeof TrackEvent
beforeEach(async () => {
  calls = []
  stored = 0
  count = () => new Response(null, { status: 206, headers: { 'content-range': `*/${stored}` } })
  vi.resetModules()
  vi.stubEnv('ANALYTICS_SECRET', 'a')
  vi.stubEnv('SUPABASE_SECRET_KEY', 'b')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://database.test')
  vi.stubGlobal('fetch', async (input: string | URL, init: RequestInit = {}) => {
    const call = { method: init.method!, url: new URL(input), body: JSON.parse(String(init.body ?? 'null')) }
    calls.push(call)
    if (call.method === 'HEAD') return count()
    stored++
    return new Response(null, { status: 201 })
  })
  ;({ reportClientError, trackClientEvent } = await import('@/features/analytics/actions'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const send = (input: unknown) => reportClientError(input as Parameters<typeof Report>[0])

describe('reportClientError', () => {
  it('stores the pattern, the kind and the number, with nobody attached', async () => {
    await send({ route: '/projects/[id]', name: 'TypeError', digest: '2467513981' })
    expect(rows()).toEqual([
      {
        event: 'client_error',
        actor_key: null,
        role: null,
        school_id: null,
        props: {
          route: '/projects/[id]',
          name: 'TypeError',
          digest: '2467513981',
          locale: 'kk',
          platform: 'android',
        },
      },
    ])
  })

  it('drops what it does not ask for: message, stack, address, role, school', async () => {
    await send({
      route: '/verify/QDM-7F3K-9P2X',
      name: 'Error',
      message: 'Аружан Сейткали',
      stack: 'at Page (https://qadam.test/verify/QDM-7F3K-9P2X)',
      props: { email: 'a@b.kz' },
      role: 'admin',
      userId: 'u-1',
    })
    expect(Object.keys(rows()[0]!.props).sort()).toEqual(['locale', 'name', 'platform', 'route'])
    expect(JSON.stringify(rows())).not.toMatch(/7F3K|Аружан|a@b\.kz|admin|u-1/)
  })

  it.each([
    ['a route that is none of ours', { route: '/Аружан/8707', name: 'Error' }, { route: '/*', name: 'Error' }],
    ['a sentence as the name', { route: '/me', name: 'Аружан не пришла' }, { route: '/me', name: 'Error' }],
    ['markup as the name', { route: '/me', name: '<img src=x>' }, { route: '/me', name: 'Error' }],
    ['a text as the number', { route: '/me', name: 'Error', digest: 'a b' }, { route: '/me', name: 'Error' }],
  ])('keeps %s out of the table', async (_, input, kept) => {
    await send(input)
    expect(rows()[0]!.props).toEqual({ ...kept, locale: 'kk', platform: 'android' })
  })

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['a text', 'x'],
    ['a list', [{ route: '/me', name: 'Error' }]],
    ['no route', { name: 'Error' }],
    ['a route of an object', { route: { toString: 'x' }, name: 'Error' }],
    ['a long route', { route: `/${'a'.repeat(120)}`, name: 'Error' }],
    ['a long name', { route: '/me', name: 'E'.repeat(61) }],
    ['a long number', { route: '/me', name: 'Error', digest: '7'.repeat(65) }],
  ])('refuses %s without asking the database', async (_, input) => {
    await expect(send(input)).resolves.toBeUndefined()
    expect(calls).toEqual([])
  })

  it('lets 30 a minute through per instance; what comes on top does not even reach the database', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T12:00:00Z') })
    for (let i = 0; i < 200; i++) await send({ route: '/me', name: 'Error' })
    expect(rows()).toHaveLength(30)
    expect(calls).toHaveLength(60)
    vi.setSystemTime(new Date('2026-12-27T12:01:00Z'))
    await send({ route: '/me', name: 'Error' })
    expect(rows()).toHaveLength(31)
  })

  it.each([
    [199, 1],
    [200, 0],
    [5000, 0],
  ])('with %i rows in the last hour, whoever sent them, stores %i more', async (before, more) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T12:00:00Z') })
    stored = before
    await send({ route: '/me', name: 'Error' })
    expect(rows()).toHaveLength(more)
    const { url } = calls[0]!
    expect(url.searchParams.get('event')).toBe('eq.client_error')
    expect(url.searchParams.get('created_at')).toBe('gte.2026-12-27T11:00:00.000Z')
  })

  it('stores nothing when it cannot count', async () => {
    count = () => new Response(null, { status: 500 })
    await expect(send({ route: '/me', name: 'Error' })).resolves.toBeUndefined()
    expect(rows()).toEqual([])
  })

  it('has no second door without limits', async () => {
    await trackClientEvent('client_error', { route: '/me', name: 'Error' }, false)
    expect(calls).toEqual([])
  })
})
