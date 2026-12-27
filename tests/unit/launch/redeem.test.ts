import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { redeemWithRetry, type RedeemClient } from '@/features/launch/redeem'
import { screenFor, type RedeemRow } from '@/features/launch/scan-contract'
import type { Database } from '@/lib/supabase/types'

const VALUE = 'AbCdEfGhIjKlMnOpQrSt_-'
const row = (over: Partial<RedeemRow> = {}): RedeemRow => ({
  result: 'redeemed',
  reason: null,
  redeemed_at: '2026-12-28T06:15:00+00:00',
  seconds_since_redeemed: 0,
  redeemed_by_me: true,
  redeemed_by_name: 'Тимур А.',
  holder_first_name: 'Аружан',
  holder_grade: 9,
  campaign_title: 'Буфет · BINOM',
  campaign_id: '60000000-0000-4000-a000-000000000001',
  is_test: false,
  scan_ref: 41,
  ...over,
})
const MINE = row({ result: 'already_used', seconds_since_redeemed: 9, scan_ref: 42 })

type Reply = { data?: unknown; status?: number; error?: { message: string; code?: string } }
const good = (r: RedeemRow = row()): Reply => ({ data: [r], status: 200 })
const NO_NETWORK: Reply = { status: 0, error: { message: 'TypeError: Failed to fetch', code: '' } }
const EXPIRED: Reply = { status: 401, error: { message: 'JWT expired', code: 'PGRST303' } }
/** Never answers by itself */
const SILENCE = 'silence' as const
/** Answers after so many milliseconds, whether anybody still waits or not */
const late = (after: number, reply: Reply) => ({ after, reply })

type Refresh = () => Promise<{ data: { session: object | null }; error: null | { name: string; status?: number } }>
const renewed: Refresh = async () => ({ data: { session: {} }, error: null })

/** A database that answers one attempt after the other from a list */
function client(replies: (Reply | typeof SILENCE | ReturnType<typeof late>)[], refresh: Refresh = renewed) {
  const calls: { fn: string; args: unknown; at: number; signal: AbortSignal }[] = []
  const refreshSession = vi.fn(refresh)
  const rpc = (fn: string, args: unknown) => ({
    abortSignal(signal: AbortSignal) {
      const next = replies[calls.length]
      calls.push({ fn, args, at: performance.now(), signal })
      const full = (r: Reply) => ({ data: null, error: null, status: 200, ...r })
      if (!next || next === SILENCE) return new Promise(() => {})
      if ('after' in next) return new Promise((done) => setTimeout(() => done(full(next.reply)), next.after))
      return Promise.resolve(full(next))
    },
  })
  return { supabase: { rpc, auth: { refreshSession } } as unknown as RedeemClient, calls, refreshSession }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** Runs the clock until the answer is there and says how long that took. */
async function finish<T>(answer: Promise<T>) {
  const from = performance.now()
  let end = Number.NaN
  void answer.then(() => (end = performance.now() - from))
  await vi.runAllTimersAsync()
  return { answer: await answer, took: Math.round(end) }
}

describe('redeemWithRetry: one question', () => {
  it('hands over the row of the database and the time it took', async () => {
    const { supabase, calls } = client([late(180, good())])
    const attempts: number[] = []
    const { answer } = await finish(redeemWithRetry(supabase, VALUE, { onAttempt: (n) => attempts.push(n) }))
    expect(answer).toEqual({ kind: 'row', row: row(), ms: 180 })
    expect(attempts).toEqual([1])
    expect(calls).toMatchObject([{ fn: 'redeem_coupon', args: { p_token: VALUE } }])
  })

  it('gives whole milliseconds, as the column for them wants', async () => {
    let now = 0.3
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 60.2))
    const { supabase } = client([good()])
    const answer = await redeemWithRetry(supabase, VALUE)
    vi.restoreAllMocks()
    expect(answer).toMatchObject({ kind: 'row', ms: 120 })
  })

  it.each([
    ['used', row({ result: 'already_used', redeemed_by_me: false }), 'used'],
    ['void', row({ result: 'invalid', reason: 'void' }), 'void'],
    ['of a stopped campaign', row({ result: 'campaign_closed', reason: 'stopped' }), 'closed'],
    ['of somebody without a grant', row({ result: 'not_authorized', reason: 'no_grant' }), 'noAccess'],
  ])('does not ask twice about a coupon that is %s', async (_, refused, screen) => {
    const { supabase, calls } = client([good(refused)])
    const { answer } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer.kind === 'row' && screenFor(answer.row)).toBe(screen)
    expect(calls).toHaveLength(1)
  })

  it.each<[string, Reply]>([
    ['the key', { status: 400, error: { message: 'rate_limited' } }],
    ['the code', { status: 400, error: { message: 'x', code: 'PT429' } }],
    ['the status', { status: 429, error: { message: '<html>Too Many Requests</html>' } }],
  ])('stops at once when there were too many, known by %s', async (_, reply) => {
    const { supabase, calls } = client([reply, good()])
    const { answer, took } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toEqual({ kind: 'rateLimited' })
    expect(calls).toHaveLength(1)
    expect(took).toBe(0)
  })
})

describe('redeemWithRetry: no answer', () => {
  it('asks the same three times, half a second and a second apart', async () => {
    const { supabase, calls } = client([NO_NETWORK, { status: 503, error: { message: 'upstream' } }, good()])
    const attempts: number[] = []
    const from = performance.now()
    const { answer } = await finish(redeemWithRetry(supabase, VALUE, { onAttempt: (n) => attempts.push(n) }))
    expect(answer).toMatchObject({ kind: 'row', ms: 1500 })
    expect(attempts).toEqual([1, 2, 3])
    expect(calls.map((c) => c.args)).toEqual(Array(3).fill({ p_token: VALUE }))
    expect(calls.map((c) => Math.round(c.at - from))).toEqual([0, 500, 1500])
  })

  it('waits 8 seconds for each, then says that nobody answers', async () => {
    const { supabase, calls } = client([SILENCE, SILENCE, SILENCE, good()])
    const { answer, took } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toEqual({ kind: 'timeout' })
    expect(calls).toHaveLength(3)
    expect(calls.every((c) => c.signal.aborted)).toBe(true) // the phone does not keep three requests open
    expect(took).toBe(8000 + 500 + 8000 + 1000 + 8000)
  })

  it.each<[string, Reply]>([
    ['the network is gone', NO_NETWORK],
    ['the server is down', { status: 503, error: { message: 'Service Unavailable' } }],
    ['the database gives up', { status: 500, error: { message: 'canceling statement', code: '57014' } }],
    ['the school network answers with its own page', { status: 200, error: { message: '<html>Sign in</html>' } }],
    ['the answer is empty', { data: [] }],
    ['the answer is nothing', { data: null }],
  ])('never makes a row out of it: %s', async (_, reply) => {
    const { supabase, calls } = client([reply, reply, reply])
    expect((await finish(redeemWithRetry(supabase, VALUE))).answer).toEqual({ kind: 'timeout' })
    expect(calls).toHaveLength(3)
  })

  it('shows my own repeat when the first answer was lost after the coupon was used', async () => {
    const { supabase } = client([SILENCE, good(MINE)])
    const { answer } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toEqual({ kind: 'row', row: MINE, ms: 8500 })
    expect(answer.kind === 'row' && screenFor(answer.row)).toBe('givenByYou')
  })

  it('does not believe a green answer that comes after its time', async () => {
    // The first «redeemed» arrives while the second question is on its way: the second one decides
    const { supabase } = client([late(8600, good()), late(400, good(MINE))])
    const { answer } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toMatchObject({ kind: 'row', row: { scan_ref: 42 } })
    expect(answer.kind === 'row' && screenFor(answer.row)).toBe('givenByYou')
  })

  it('stays without an answer when all three come too late', async () => {
    const { supabase } = client([late(30_000, good()), late(30_000, good(MINE)), late(30_000, good(MINE))])
    const { answer, took } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toEqual({ kind: 'timeout' })
    expect(took).toBe(25_500)
  })
})

describe('redeemWithRetry: the session', () => {
  const missing: Refresh = async () => ({ data: { session: null }, error: { name: 'AuthSessionMissingError' } })
  const refused: Refresh = async () => ({ data: { session: null }, error: { name: 'AuthApiError', status: 400 } })

  it.each<[string, Reply]>([
    ['401', EXPIRED],
    ['PGRST301', { status: 400, error: { message: 'x', code: 'PGRST301' } }],
    ['the key of the function', { status: 403, error: { message: 'not_authenticated', code: '42501' } }],
  ])('gets a new token after %s and asks the same again', async (_, reply) => {
    const { supabase, calls, refreshSession } = client([reply, good()])
    const { answer } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer.kind).toBe('row')
    expect(refreshSession).toHaveBeenCalledOnce()
    expect(calls.map((c) => c.args)).toEqual([{ p_token: VALUE }, { p_token: VALUE }])
  })

  it('waits for the new token before it asks again', async () => {
    const slow: Refresh = () =>
      new Promise((done) => setTimeout(() => done({ data: { session: {} }, error: null }), 3000))
    const { supabase, calls } = client([EXPIRED, good()], slow)
    const from = performance.now()
    await finish(redeemWithRetry(supabase, VALUE))
    expect(calls.map((c) => Math.round(c.at - from))).toEqual([0, 3000])
  })

  it.each([
    ['there is none', missing],
    ['the server refuses to renew it', refused],
    ['it is gone without a word', async () => ({ data: { session: null }, error: null })],
  ])('says so when the session is over: %s', async (_, refresh) => {
    const { supabase, calls } = client([EXPIRED, good()], refresh)
    const { answer } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toEqual({ kind: 'signedOut' })
    expect(calls).toHaveLength(1)
  })

  it('also when it ends in the middle, at the last attempt', async () => {
    const { supabase } = client([NO_NETWORK, NO_NETWORK, EXPIRED], refused)
    expect((await finish(redeemWithRetry(supabase, VALUE))).answer).toEqual({ kind: 'signedOut' })
  })

  it.each<[string, Refresh]>([
    ['no network', async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError', status: 0 } })],
    ['another tab was faster', async () => ({ data: { session: null }, error: { name: 'AuthRefreshDiscardedError' } })],
    ['too many at once', async () => ({ data: { session: null }, error: { name: 'AuthApiError', status: 429 } })],
    ['a server in trouble', async () => ({ data: { session: null }, error: { name: 'AuthApiError', status: 507 } })],
    ['an answer nobody understands', async () => ({ data: { session: null }, error: { name: 'AuthUnknownError' } })],
    ['no answer at all', () => new Promise(() => {})],
    ['an accident', () => Promise.reject(new Error('lock'))],
  ])('signs nobody out because of %s', async (_, refresh) => {
    const { supabase, calls } = client([EXPIRED, good()], refresh)
    expect((await finish(redeemWithRetry(supabase, VALUE))).answer.kind).toBe('row')
    expect(calls).toHaveLength(2)

    const never = client([EXPIRED, EXPIRED, EXPIRED], refresh)
    expect((await finish(redeemWithRetry(never.supabase, VALUE))).answer).toEqual({ kind: 'timeout' })
  })
})

describe('redeemWithRetry: the page is left', () => {
  it('asks no more', async () => {
    const page = new AbortController()
    const { supabase, calls } = client([NO_NETWORK, good()])
    setTimeout(() => page.abort(), 200)
    const { answer, took } = await finish(redeemWithRetry(supabase, VALUE, { signal: page.signal }))
    expect(answer).toEqual({ kind: 'timeout' })
    expect(calls).toHaveLength(1)
    expect(took).toBe(200)
  })

  it('stops a question that is on its way', async () => {
    const page = new AbortController()
    const { supabase, calls } = client([late(1000, good())])
    setTimeout(() => page.abort(), 200)
    expect((await finish(redeemWithRetry(supabase, VALUE, { signal: page.signal }))).answer.kind).toBe('timeout')
    expect(calls[0]!.signal.aborted).toBe(true)
  })

  it('asks nothing when it is too late already', async () => {
    const { supabase, calls } = client([good()])
    const onAttempt = vi.fn()
    const { answer } = await finish(redeemWithRetry(supabase, VALUE, { signal: AbortSignal.abort(), onAttempt }))
    expect(answer).toEqual({ kind: 'timeout' })
    expect(calls).toHaveLength(0)
    expect(onAttempt).not.toHaveBeenCalled()
  })

  it('not even when that happens on the way to the question: a coupon would be used that nobody sees', async () => {
    const page = new AbortController()
    const { supabase, calls } = client([good()])
    const onAttempt = () => page.abort()
    const { answer, took } = await finish(redeemWithRetry(supabase, VALUE, { signal: page.signal, onAttempt }))
    expect(answer).toEqual({ kind: 'timeout' })
    expect(calls).toHaveLength(0)
    expect(took).toBe(0)
  })

  it('leaves nothing behind on the signal of a page that scans all day', async () => {
    const { signal } = new AbortController()
    const listening = new Set<unknown>()
    const add = vi.spyOn(signal, 'addEventListener').mockImplementation((_, listener) => void listening.add(listener))
    vi.spyOn(signal, 'removeEventListener').mockImplementation((_, listener) => void listening.delete(listener))
    const { supabase } = client([NO_NETWORK, EXPIRED, good()])
    expect((await finish(redeemWithRetry(supabase, VALUE, { signal }))).answer.kind).toBe('row')
    expect(add).toHaveBeenCalledTimes(6) // three questions, two waits, one new token
    expect(listening.size).toBe(0)
  })
})

describe('redeemWithRetry with the real client', () => {
  type Request = { url: string; method?: string; body: unknown; signal?: AbortSignal | null }
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  const NOW = new Date('2026-12-28T06:15:00Z')

  /** `answer` gets the number of the request to the database; requests to the sign-in service go to `auth` */
  function real(answer: (n: number, r: Request) => Promise<Response>, auth?: () => Promise<Response>, session = false) {
    vi.setSystemTime(NOW)
    const db: Request[] = []
    const signIn: Request[] = []
    const stored = JSON.stringify({
      access_token: 'a.b.c',
      refresh_token: 'refresh-1',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: NOW.getTime() / 1000 + 3600,
      user: { id: 'u' },
    })
    const supabase = createClient<Database>('http://127.0.0.1:54321', 'sb_publishable_ci_placeholder', {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: true,
        storageKey: `test-${Math.random()}`,
        storage: { getItem: () => (session ? stored : null), setItem: () => {}, removeItem: () => {} },
      },
      global: {
        fetch: (input, init) => {
          const url = String(input)
          const request = { url, method: init?.method, body: init?.body, signal: init?.signal }
          if (url.includes('/auth/v1/')) {
            signIn.push(request)
            return auth!()
          }
          db.push(request)
          return answer(db.length, request)
        },
      },
    })
    return { supabase, db, signIn }
  }

  it('sends one and the same request each time, the code only in its body', async () => {
    const { supabase, db } = real((n) =>
      n < 3 ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(json([row()])),
    )
    const { answer } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toMatchObject({ kind: 'row', row: { result: 'redeemed', scan_ref: 41 } })
    expect(db).toHaveLength(3)
    for (const { url, method, body } of db) {
      expect(url).toBe('http://127.0.0.1:54321/rest/v1/rpc/redeem_coupon')
      expect(method).toBe('POST')
      expect(body).toBe(JSON.stringify({ p_token: VALUE }))
    }
  })

  const CLOSED = (reason: 'not_started' | 'ended' | 'stopped') => row({ result: 'campaign_closed', reason })
  const TIMES = { redeem_starts_at: '2026-12-28T09:00:00+00:00', redeem_ends_at: '2026-12-28T10:30:00+00:00' }
  it.each(['not_started', 'ended'] as const)('%s: asks when the campaign takes coupons now', async (reason) => {
    const { supabase, db } = real((n) => Promise.resolve(json(n === 1 ? [CLOSED(reason)] : TIMES)))
    const { answer } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toMatchObject({
      kind: 'row',
      row: { reason },
      times: { startsAt: TIMES.redeem_starts_at, endsAt: TIMES.redeem_ends_at },
    })
    expect(db).toHaveLength(2)
    // Named columns only: `campaigns` has a grant for each of them (Δ6). The code stands in no address.
    const url = new URL(db[1]!.url)
    expect(url.pathname).toBe('/rest/v1/campaigns')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      select: 'redeem_starts_at,redeem_ends_at',
      id: `eq.${CLOSED(reason).campaign_id}`,
    })
    expect(url.href).not.toContain(VALUE)
  })

  it('answers after two seconds without the times when they do not come, and asks for none otherwise', async () => {
    const { supabase, db } = real((n) =>
      n === 1 ? Promise.resolve(json([CLOSED('not_started')])) : new Promise(() => {}),
    )
    const { answer, took } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toEqual({ kind: 'row', row: CLOSED('not_started'), ms: 0, times: null })
    expect(took).toBe(2_000)
    expect(db[1]!.signal?.aborted).toBe(true)
    for (const quiet of [row(), MINE, CLOSED('stopped')]) {
      const one = real(() => Promise.resolve(json([quiet])))
      expect((await finish(redeemWithRetry(one.supabase, VALUE))).answer).toEqual({ kind: 'row', row: quiet, ms: 0 })
      expect(one.db).toHaveLength(1)
    }
  })

  it('gives up a request that hangs', async () => {
    const hang = (_: number, { signal }: Request) =>
      new Promise<Response>((_done, fail) =>
        signal?.addEventListener('abort', () => fail(new DOMException('Aborted', 'AbortError'))),
      )
    const { supabase, db } = real(hang)
    const { answer, took } = await finish(redeemWithRetry(supabase, VALUE))
    expect(answer).toEqual({ kind: 'timeout' })
    expect(took).toBe(25_500)
    expect(db.every(({ signal }) => signal?.aborted)).toBe(true)
  })

  it('knows the limit of the database', async () => {
    const { supabase, db } = real(() => Promise.resolve(json({ code: 'PT429', message: 'rate_limited' }, 429)))
    expect((await finish(redeemWithRetry(supabase, VALUE))).answer).toEqual({ kind: 'rateLimited' })
    expect(db).toHaveLength(1)
  })

  const denied = { code: '42501', message: 'permission denied for function redeem_coupon' }

  it('sends somebody without a session to the sign-in', async () => {
    const { supabase, db } = real(() => Promise.resolve(json(denied, 401)))
    expect((await finish(redeemWithRetry(supabase, VALUE))).answer).toEqual({ kind: 'signedOut' })
    expect(db).toHaveLength(1)
  })

  it('renews an expired session and asks again', async () => {
    const { supabase, db, signIn } = real(
      (n) => Promise.resolve(n === 1 ? json({ code: 'PGRST303', message: 'JWT expired' }, 401) : json([row()])),
      () =>
        Promise.resolve(
          json({ access_token: 'd.e.f', refresh_token: 'refresh-2', expires_in: 3600, user: { id: 'u' } }),
        ),
      true,
    )
    expect((await finish(redeemWithRetry(supabase, VALUE))).answer.kind).toBe('row')
    expect(db).toHaveLength(2)
    expect(signIn).toHaveLength(1)
  })

  it('notices that the session was ended elsewhere', async () => {
    const { supabase } = real(
      () => Promise.resolve(json({ code: 'PGRST303', message: 'JWT expired' }, 401)),
      () => Promise.resolve(json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400)),
      true,
    )
    expect((await finish(redeemWithRetry(supabase, VALUE))).answer).toEqual({ kind: 'signedOut' })
  })
})
