// @vitest-environment node
import { createServerClient } from '@supabase/ssr'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readClaims } from '@/lib/auth/claims'
import { authFetch } from '@/lib/supabase/auth-fetch'
import { updateSession } from '@/lib/supabase/proxy'

// A whole school behind one address (docs/04 §3.4, FM-18, FM-19): the installed library with a network that says «too many».
const AUTH = 'https://project.example.test'
const COOKIE = 'sb-project-auth-token'
const NOW = Date.parse('2026-12-28T07:00:00Z')
const user = { id: '7a0f6f0e-3c1b-4c53-9a6e-0a5c1f1d2e4a', aud: 'authenticated', email: 'aru@example.test' }
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const session = (seconds: number) => {
  const expires_at = Math.floor(NOW / 1000) + seconds
  const claims = { sub: user.id, role: 'authenticated', exp: expires_at }
  const access_token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part(claims)}.${'x'.repeat(43)}`
  return { access_token, refresh_token: 'made-up', expires_at, expires_in: seconds, token_type: 'bearer', user }
}
const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const TOO_MANY = { code: 429, error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' }

/** What Auth says to one request for a token after the other; the last answer stays */
let answers: (() => Response)[] = []
const tokens = vi.fn(() => (answers.length > 1 ? answers.shift()! : answers[0]!)())
const network = vi.fn(async (to: unknown) => (String(to).includes('/token?') ? tokens() : json(200, user)))
const busy = () => json(429, TOO_MANY)
const good = () => json(200, session(3_600))
const lost = () => {
  throw new TypeError('fetch failed')
}

const jar = new Map<string, string>()
const createClient = () =>
  createServerClient(AUTH, 'publishable', {
    global: { fetch: authFetch },
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (all) => all.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  })
/** The answer, and how long it took */
async function timed<T>(work: Promise<T>): Promise<{ answer: T; ms: number }> {
  let ms = 0
  const done = work.then((answer) => ({ answer, ms }))
  for (; ms < 40_000; ms += 100) await vi.advanceTimersByTimeAsync(100)
  return done
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  vi.stubGlobal('fetch', network)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.clearAllMocks()
  jar.clear()
  jar.set(COOKIE, `base64-${Buffer.from(JSON.stringify(session(-60))).toString('base64url')}`)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('a session that has run out', () => {
  it('«too many» once: it waits 1.5 to 3 s and is renewed', async () => {
    answers = [busy, good]
    const { answer, ms } = await timed(readClaims(createClient()))
    expect(answer).toMatchObject({ sub: user.id })
    expect(tokens).toHaveBeenCalledTimes(2)
    expect(ms).toBeGreaterThanOrEqual(1_500)
    expect(ms).toBeLessThanOrEqual(3_500)
  })

  it.each([
    ['«too many» all the time', busy],
    ['a server that is down', () => json(503, {})],
    ['no network', lost],
  ])('%s: nobody knows who it is after 10 s, and nobody is signed out', async (_, given) => {
    answers = [given]
    const { answer, ms } = await timed(readClaims(createClient()))
    expect(answer).toBeUndefined()
    expect(ms).toBeLessThanOrEqual(10_100)
    expect(jar.has(COOKIE)).toBe(true)
  })

  it('a refusal is one: signed out, and the session goes', async () => {
    answers = [() => json(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' })]
    const { answer } = await timed(readClaims(createClient()))
    expect(answer).toBeNull()
    expect(tokens).toHaveBeenCalledTimes(1)
    expect([...jar]).toEqual([])
  })

  describe('in the proxy', () => {
    beforeEach(() => {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', AUTH)
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable')
    })
    const visit = () => {
      const headers = { cookie: `${COOKIE}=${jar.get(COOKIE)}` }
      return updateSession(new NextRequest('https://qadam.test/me/coupon?c=binom', { headers }))
    }

    it('a busy Auth leads nobody to /login, where the phone forgets its coupon', async () => {
      answers = [busy]
      const { answer } = await timed(visit())
      expect(answer.headers.get('x-middleware-next')).toBe('1')
      expect(answer.headers.get('set-cookie')).toBeNull()
    })
    it('a renewed session goes to the page and to the browser', async () => {
      answers = [busy, good]
      const { answer } = await timed(visit())
      expect(answer.headers.get('x-middleware-next')).toBe('1')
      expect(answer.headers.get('set-cookie')).toContain(COOKIE)
    })
    it('a session that is over does lead there', async () => {
      answers = [() => json(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' })]
      const { answer } = await timed(visit())
      expect(answer.headers.get('location')).toBe('https://qadam.test/login?next=%2Fme%2Fcoupon%3Fc%3Dbinom')
    })
  })
})

describe('the return from Google', () => {
  const comeBack = async () => {
    jar.clear()
    const supabase = createClient()
    const redirectTo = 'https://qadam.test/auth/callback'
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
    return timed(supabase.auth.exchangeCodeForSession('code'))
  }

  it('is asked for up to four times: the library asks once, and then the proof is gone', async () => {
    answers = [busy, () => json(500, {}), lost, good]
    const { answer, ms } = await comeBack()
    expect(answer.error).toBeNull()
    expect(answer.data.session?.user.id).toBe(user.id)
    expect(tokens).toHaveBeenCalledTimes(4)
    expect(ms).toBeGreaterThanOrEqual(4_500)
    expect(ms).toBeLessThanOrEqual(9_200)
  })
  it('a refusal comes at once', async () => {
    answers = [() => json(404, { code: 404, error_code: 'flow_state_not_found', msg: 'gone' })]
    const { answer, ms } = await comeBack()
    expect(answer.error?.code).toBe('flow_state_not_found')
    expect(tokens).toHaveBeenCalledTimes(1)
    expect(ms).toBeLessThan(200)
  })
  it('a broken answer that has used up the code is no «other browser»', async () => {
    const spent = () => json(404, { code: 404, error_code: 'flow_state_not_found', msg: 'gone' })
    for (const [first, code] of [
      [() => json(502, {}), undefined],
      [lost, undefined],
      [busy, 'flow_state_not_found'], // refused at the door: nothing was used up
    ] as const) {
      answers = [first, spent]
      const { answer } = await comeBack()
      expect([answer.error !== null, answer.error?.code]).toEqual([true, code])
    }
  })
  it('after the fourth time the answer is what Auth has said', async () => {
    answers = [busy]
    const { answer } = await comeBack()
    expect(answer.error?.code).toBe('over_request_rate_limit')
    expect(tokens).toHaveBeenCalledTimes(4)
  })
})

it('everything else goes through as it is: a password has its own way to wait, and the tables theirs', async () => {
  const init = { method: 'POST', body: '{}' }
  for (const path of ['/auth/v1/token?grant_type=password', '/auth/v1/otp', '/rest/v1/coupons?select=status']) {
    network.mockResolvedValueOnce(busy())
    expect((await authFetch(AUTH + path, init)).status).toBe(429)
    expect(network).toHaveBeenLastCalledWith(AUTH + path, init)
  }
  expect(network).toHaveBeenCalledTimes(3)
})
