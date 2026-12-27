// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { onRequestError as Hook } from '@/instrumentation'

// Errors of the server as events (P7 §5.10, P7-S20). Everything up to the request to the database is the real thing.
const URL_ = 'http://database.test'
const REQUEST_CONTEXT = Symbol.for('@next/request-context')

type Call = { method: string; url: string; body: unknown }
let calls: Call[] = []
let answer: (call: Call, signal?: AbortSignal | null) => Response | Promise<Response>
const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

const request = {
  path: '/coupon/9f2c1e7ab0?name=Aruzhan',
  method: 'GET',
  headers: { cookie: 'sb-access-token=eyJ', referer: 'https://qadam.test/me' },
}
const context = (routePath: string, routeType: 'render' | 'route' | 'action' | 'proxy' = 'render') => ({
  routerKind: 'App Router' as const,
  routePath,
  routeType,
  revalidateReason: undefined,
})
const failure = (digest?: string) =>
  Object.assign(new Error('Аружан Сейткали, +7 701 000 00 00'), digest === undefined ? {} : { digest })

let onRequestError: typeof Hook
beforeEach(async () => {
  calls = []
  answer = () => new Response(null, { status: 201 })
  logged.mockClear()
  vi.resetModules() // a fresh minute
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  vi.stubEnv('ANALYTICS_SECRET', 'a')
  vi.stubEnv('SUPABASE_SECRET_KEY', 'b')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_)
  vi.stubGlobal('fetch', async (input: string | URL, init: RequestInit = {}) => {
    const call = { method: init.method ?? 'GET', url: String(input), body: JSON.parse(String(init.body ?? 'null')) }
    calls.push(call)
    return answer(call, init.signal)
  })
  ;({ onRequestError } = await import('@/instrumentation'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  delete (globalThis as { [key: symbol]: unknown })[REQUEST_CONTEXT]
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('an error of the server', () => {
  it('is one row: the pattern of the route, its kind and the number, nothing of the request, the message or a person', async () => {
    await onRequestError(failure('2467513981@E394'), request, context('/(public)/coupon/[token]/page'))
    expect(calls).toEqual([
      {
        method: 'POST',
        url: `${URL_}/rest/v1/analytics_events`,
        body: {
          event: 'server_error',
          actor_key: null,
          role: null,
          school_id: null,
          props: { route: '/coupon/[token]', route_type: 'render', digest: '2467513981@E394', platform: 'other' },
        },
      },
    ])
  })

  it.each([
    ['a route handler, whose errors have no number', undefined, 'route', '/api/certificates/[id]/pdf/route'],
    ['an action', '12', 'action', '/(app)/(student)/volunteer/[id]/page'],
    ['the proxy', undefined, 'proxy', '/proxy'],
  ] as const)('of %s is told apart', async (_, digest, type, file) => {
    await onRequestError(failure(digest), request, context(file, type))
    expect(calls[0]!.body).toMatchObject({ props: { route_type: type } })
    expect(calls[0]!.body).toHaveProperty(['props', 'route'], expect.stringMatching(/^\/(api|volunteer|proxy)/))
    expect((calls[0]!.body as { props: object }).props).toEqual(
      expect.objectContaining(digest ? { digest } : { platform: 'other' }),
    )
  })

  it.each([['a text'], [null], [undefined], [{ digest: 7 }], [failure('Аружан Сейткали')], [failure('9'.repeat(65))]])(
    'that is odd (%s) is counted without a number that could say something',
    async (error) => {
      await onRequestError(error, request, context('/(app)/(student)/home/page'))
      expect(calls).toHaveLength(1)
      expect(JSON.stringify(calls[0]!.body)).not.toMatch(/Аружан|99999|a text/)
      expect(calls[0]!.body).toMatchObject({ event: 'server_error', props: { route: '/home' } })
    },
  )

  it.each(['The destination stream errored while writing data.', 'The destination stream closed early.'])(
    'somebody who left before the page was complete is none: %s',
    async (message) => {
      const left = Object.assign(new Error(message), { digest: '3078071231' })
      for (let i = 0; i < 40; i++) await onRequestError(left, request, context('/(app)/(student)/home/page'))
      expect(calls).toEqual([])
      expect(logged).not.toHaveBeenCalled() // Next has logged it
      await onRequestError(failure('1'), request, context('/(app)/(student)/home/page'))
      expect(calls).toHaveLength(1) // and those who left have not used up the limit
    },
  )

  it('is stored 30 times a minute, then only logged, without the message or the address', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T12:00:00Z') })
    for (let i = 0; i < 31; i++) await onRequestError(failure('7'), request, context('/(public)/coupon/[token]/page'))
    expect(calls).toHaveLength(30)
    expect(console.error).toHaveBeenCalledTimes(1)
    const line = JSON.stringify(vi.mocked(console.error).mock.calls[0])
    expect(line).toContain('/coupon/[token]')
    expect(line).not.toMatch(/9f2c1e7ab0|Аружан|sb-access-token/)
    vi.setSystemTime(new Date('2026-12-27T12:00:59.999Z'))
    await onRequestError(failure('7'), request, context('/(public)/coupon/[token]/page'))
    expect(calls).toHaveLength(30)
    vi.setSystemTime(new Date('2026-12-27T12:01:00Z'))
    await onRequestError(failure('7'), request, context('/(public)/coupon/[token]/page'))
    expect(calls).toHaveLength(31)
  })

  it('keeps the instance awake where Next does not wait for it', async () => {
    const waitUntil = vi.fn()
    ;(globalThis as { [key: symbol]: unknown })[REQUEST_CONTEXT] = { get: () => ({ waitUntil }) }
    await onRequestError(failure(), request, context('/(public)/page'))
    expect(waitUntil).toHaveBeenCalledTimes(1)
    await expect(waitUntil.mock.calls[0]![0]).resolves.toBeUndefined()
  })

  it.each([
    ['refuses', () => Response.json({ code: '42501', message: 'Аружан' }, { status: 403 }), /42501/],
    ['cannot be reached', () => Promise.reject(new TypeError('fetch failed http://database.test')), /no answer/],
  ])('makes no second error when the database %s', async (_, reply, said) => {
    answer = reply
    await expect(onRequestError(failure('7'), request, context('/(public)/page'))).resolves.toBeUndefined()
    const line = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(line).toMatch(said)
    expect(line).not.toMatch(/Аружан|database\.test/)
  })

  it('lets the failed request go after two seconds when the database does not answer', async () => {
    const start = Date.now()
    answer = (_, signal) =>
      new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason as Error)))
    await onRequestError(failure('7'), request, context('/api/cron/tick/route', 'route'))
    expect(Date.now() - start).toBeGreaterThan(1900)
    expect(Date.now() - start).toBeLessThan(2900)
  })

  it.each(['ANALYTICS_SECRET', 'SUPABASE_SECRET_KEY', 'NEXT_PUBLIC_SUPABASE_URL'])(
    'is not stored without %s, and nothing breaks',
    async (name) => {
      vi.stubEnv(name, '')
      await expect(onRequestError(failure('7'), request, context('/(public)/page'))).resolves.toBeUndefined()
      expect(calls).toEqual([])
    },
  )

  it('is left to Next outside of Node.js', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge')
    await onRequestError(failure('7'), request, context('/(public)/page'))
    expect(calls).toEqual([])
  })
})
