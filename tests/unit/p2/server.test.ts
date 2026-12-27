import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The server side of sign-in: the launch cookie, both route handlers and the viewer (P2 §5.5, §9.2).
type Row = Record<string, unknown> | null
const jar = new Map<string, string>()
const cookieSet = vi.fn((name: string, value: string) => void jar.set(name, value))
const rpc = vi.fn<(name: string, args?: unknown) => Promise<{ error: Row }>>()
const exchange = vi.fn<(code: string) => Promise<{ error: Row }>>()
const verifyOtp = vi.fn<(args: unknown) => Promise<{ data: { user: Row }; error: Row }>>()
let claims: Row = null
let authError: Error | null = null
let tables: Record<string, { data: unknown; error?: Row }> = {}
const selected: Record<string, string> = {}

vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), cache: (fn: unknown) => fn }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
    has: (n: string) => jar.has(n),
    set: cookieSet,
    delete: (n: string) => void jar.delete(typeof n === 'string' ? n : (n as { name: string }).name),
  }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: claims ? { claims } : null, error: authError }),
      exchangeCodeForSession: exchange,
      verifyOtp,
    },
    rpc,
    from: (table: string) => {
      const answer = async () => ({ error: null, ...(tables[table] ?? { data: null }) })
      const q: Record<string, unknown> = {}
      for (const m of ['eq', 'is', 'or', 'limit', 'order']) q[m] = () => q
      q.select = (columns: string) => {
        selected[table] = columns
        return q
      }
      q.maybeSingle = answer
      q.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => answer().then(ok, no)
      return q
    },
  }),
}))

const { decodeLaunchCookie, encodeLaunchCookie, LAUNCH_COOKIE } = await import('@/features/launch/complete-profile')
const callback = await import('@/app/auth/callback/route')
const confirm = await import('@/app/auth/confirm/route')
const { getViewer, requireOnboarded, requireRole, requireUserId, requireViewer, staffGate } =
  await import('@/lib/auth/viewer')
const { createClient } = await import('@/lib/supabase/server')

const launch = {
  slug: 'binom',
  first_name: 'Аружан',
  last_name: 'С',
  grade: 9,
  locale: 'kk' as const,
  privacy_version: 'v1',
}
const visit = async (path: string) => {
  const res = await callback.GET(new NextRequest(`http://localhost:3000${path}`))
  return res.headers.get('location')
}

beforeEach(() => {
  jar.clear()
  claims = null
  authError = null
  tables = {}
  vi.clearAllMocks()
  exchange.mockResolvedValue({ error: null })
  verifyOtp.mockResolvedValue({ data: { user: null }, error: null })
  rpc.mockResolvedValue({ error: null })
})

describe('launch cookie', () => {
  it('survives the round trip and rejects anything else', () => {
    expect(decodeLaunchCookie(encodeLaunchCookie(launch))).toEqual(launch)
    const forged = (patch: object) => Buffer.from(JSON.stringify({ ...launch, ...patch })).toString('base64url')
    for (const raw of ['', 'x', forged({ slug: '../admin' }), forged({ grade: 12 }), forged({ first_name: '' })])
      expect(() => decodeLaunchCookie(raw)).toThrow()
  })
})

describe('/auth/callback', () => {
  it('sends a finished sign-in to a safe next', async () => {
    expect(await visit('/auth/callback?code=c&next=/home')).toBe('http://localhost:3000/home')
    expect(await visit('/auth/callback?code=c&next=//evil.com')).toBe('http://localhost:3000/')
  })

  it('reports "another browser" to the launch page or to /login (C13)', async () => {
    exchange.mockResolvedValue({ error: { code: 'pkce_code_verifier_not_found' } })
    expect(await visit('/auth/callback?code=c&next=/go/binom')).toBe(
      'http://localhost:3000/go/binom?auth_error=other_browser',
    )
    expect(await visit('/auth/callback?code=c&next=/home')).toBe(
      'http://localhost:3000/login?error=pkce_code_verifier_not_found',
    )
    exchange.mockResolvedValue({ error: { code: 'unexpected_failure' } })
    expect(await visit('/auth/callback?code=c&next=/go/binom')).toBe('http://localhost:3000/go/binom?auth_error=google')
  })

  it('handles a cancelled sign-in', async () => {
    expect(await visit('/auth/callback?error=access_denied')).toBe('http://localhost:3000/login?error=access_denied')
    expect(await visit('/auth/callback')).toBe('http://localhost:3000/login?error=auth_callback')
    expect(await visit('/auth/callback?error=access_denied&next=/go/binom')).toBe(
      'http://localhost:3000/go/binom?auth_error=google',
    )
  })

  it('copies profiles.locale into the cookie once', async () => {
    claims = { sub: 'u-1' }
    tables = { profiles: { data: { locale: 'kk', onboarded_at: 'x' } } }
    await visit('/auth/callback?code=c&next=/home')
    expect(jar.get('NEXT_LOCALE')).toBe('kk')
    tables = { profiles: { data: { locale: 'en', onboarded_at: 'x' } } }
    await visit('/auth/callback?code=c&next=/home')
    expect(jar.get('NEXT_LOCALE')).toBe('kk')
  })
})

describe('completePendingLaunchProfile, through the callback (P2-S13)', () => {
  beforeEach(() => {
    claims = { sub: 'u-1' }
    jar.set(LAUNCH_COOKIE, encodeLaunchCookie(launch))
    tables = { profiles: { data: { locale: 'kk', onboarded_at: null } }, campaigns: { data: { school_id: 's-1' } } }
  })

  it('onboards once with the campaign and deletes the cookie', async () => {
    expect(await visit('/auth/callback?code=c&next=/go/binom')).toBe('http://localhost:3000/go/binom')
    expect(rpc).toHaveBeenCalledExactlyOnceWith('complete_onboarding', {
      p_role: 'student',
      p_first_name: 'Аружан',
      p_last_name: 'С',
      p_grade: 9,
      p_campaign_slug: 'binom',
      p_school_id: 's-1',
      p_accept_terms: true,
      p_privacy_version: 'v1',
      p_locale: 'kk',
    })
    expect(jar.has(LAUNCH_COOKIE)).toBe(false)
  })

  it('ignores and deletes a cookie of another campaign, or of an onboarded student', async () => {
    await visit('/auth/callback?code=c&next=/go/other')
    expect(rpc).not.toHaveBeenCalled()
    expect(jar.has(LAUNCH_COOKIE)).toBe(false)
    jar.set(LAUNCH_COOKIE, encodeLaunchCookie(launch))
    tables.profiles = { data: { locale: 'kk', onboarded_at: '2026-12-01' } }
    await visit('/auth/callback?code=c&next=/go/binom')
    expect(rpc).not.toHaveBeenCalled()
    expect(jar.has(LAUNCH_COOKIE)).toBe(false)
  })

  it('keeps nothing of the form when the sign-in is cancelled or fails: the next person has another name (N6)', async () => {
    for (const [answer, code] of [
      ['error=access_denied', undefined],
      ['code=c', 'unexpected_failure'],
      ['code=c', 'pkce_code_verifier_not_found'],
    ] as const) {
      exchange.mockResolvedValueOnce({ error: code ? { code } : null })
      jar.set(LAUNCH_COOKIE, encodeLaunchCookie(launch))
      expect(await visit(`/auth/callback?${answer}&next=/go/binom`)).toContain('/go/binom?auth_error=')
      expect(jar.has(LAUNCH_COOKIE)).toBe(false)
      exchange.mockReset().mockResolvedValue({ error: null })
      await visit('/auth/callback?code=d&next=/go/binom')
    }
    expect(rpc).not.toHaveBeenCalled()
  })

  it('more than five minutes at Google: from the start page back to the campaign, for as long as its form is kept', async () => {
    expect(await visit('/auth/callback?error=expired')).toBe('http://localhost:3000/go/binom?auth_error=google')
    expect(jar.has(LAUNCH_COOKIE)).toBe(false)
    expect(await visit('/auth/callback?error=expired')).toBe('http://localhost:3000/login?error=auth_callback')
    jar.set(LAUNCH_COOKIE, 'garbage')
    expect(await visit('/auth/callback?error=expired')).toBe('http://localhost:3000/login?error=auth_callback')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('never blocks the redirect, and logs a code instead of personal data', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'Аружан already_onboarded' } })
    expect(await visit('/auth/callback?code=c&next=/go/binom')).toBe('http://localhost:3000/go/binom')
    jar.set(LAUNCH_COOKIE, 'garbage')
    expect(await visit('/auth/callback?code=c&next=/go/binom')).toBe('http://localhost:3000/go/binom')
    expect(log).toHaveBeenCalled()
    expect(JSON.stringify(log.mock.calls)).not.toContain('Аружан')
    log.mockRestore()
  })
})

describe('/auth/confirm', () => {
  const open = (query: string) => confirm.GET(new NextRequest(`http://localhost:3000/auth/confirm${query}`))

  it('opens the session and follows a same-origin next', async () => {
    const next = encodeURIComponent('http://localhost:3000/onboarding?role=teacher')
    await expect(open(`?token_hash=h&type=email&next=${next}`)).rejects.toThrow('REDIRECT /onboarding?role=teacher')
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'email', token_hash: 'h' })
  })

  it('never leaves the site and never loops into /auth', async () => {
    for (const next of [
      'https://evil.com/x',
      '//evil.com',
      'javascript:alert(1)',
      'http://localhost:3000//evil.com',
      '/auth/confirm',
    ])
      await expect(open(`?token_hash=h&type=email&next=${encodeURIComponent(next)}`)).rejects.toThrow(/^REDIRECT \/$/)
  })

  it('sends a used, expired or malformed link to /login', async () => {
    verifyOtp.mockResolvedValue({ data: { user: null }, error: { code: 'otp_expired' } })
    await expect(open('?token_hash=h&type=email')).rejects.toThrow('REDIRECT /login?error=confirm_link')
    verifyOtp.mockClear()
    await expect(open('?type=email')).rejects.toThrow('REDIRECT /login?error=confirm_link')
    await expect(open('?token_hash=h&type=sms')).rejects.toThrow('REDIRECT /login?error=confirm_link')
    expect(verifyOtp).not.toHaveBeenCalled()
  })
})

describe('viewer (docs/03 §5.13)', () => {
  const profile = {
    id: 'u-1',
    role: 'student',
    school_id: 's-1',
    onboarded_at: '2026-12-01',
    teacher_status: 'none',
    locale: 'kk',
    display_name: 'Аружан С.',
    avatar_preset: 'fox',
    grade: 9,
    school_verified_at: '2026-12-02',
    school_verified_via: 'join_code',
  }
  const signIn = (patch: object = {}, more: typeof tables = {}) => {
    claims = { sub: 'u-1' }
    tables = { profiles: { data: { ...profile, ...patch } }, coordinator_grants: { data: [] }, ...more }
  }

  it('is null when signed out, and requireViewer goes to /login', async () => {
    expect(await getViewer()).toBeNull()
    await expect(requireViewer()).rejects.toThrow('REDIRECT /login')
  })

  it('an Auth that does not answer signs nobody out: the page fails and can be asked again', async () => {
    authError = new AuthRetryableFetchError('HTTP 503', 503)
    await expect(getViewer()).rejects.toThrow('no answer from auth')
    await expect(requireViewer()).rejects.toThrow('no answer from auth')
    await expect(requireUserId(await createClient())).rejects.toThrow('no answer from auth')
  })

  it('describes a verified student', async () => {
    signIn({}, { coordinator_grants: { data: [{ scope: 'initiative', scope_id: 'i-1', expires_at: null }] } })
    expect(await getViewer()).toEqual({
      id: 'u-1',
      role: 'student',
      schoolId: 's-1',
      onboarded: true,
      teacherStatus: 'none',
      isStudentMember: true,
      isStaff: false,
      isSchoolAdmin: false,
      isCommittee: false,
      isAdmin: false,
      locale: 'kk',
      displayName: 'Аружан С.',
      avatarPreset: 'fox',
      liveGrants: [{ scope: 'initiative', id: 'i-1', expiresAt: null }],
      grade: 9,
      schoolVerifiedVia: 'join_code',
      membershipDeclined: false,
      deletionRequestedAt: null,
      institution: null,
      committeeSeatRevoked: false,
    })
  })

  it('reads no contact data', async () => {
    signIn()
    await getViewer()
    expect(selected.profile_private!.split(/,\s*/).sort()).toEqual(['deletion_requested_at', 'membership_declined_at'])
    expect(Object.values(selected).join()).not.toMatch(/\*|email|phone|birth/)
  })

  it('gives staff rights only to verified staff', async () => {
    signIn({ role: 'teacher', teacher_status: 'pending' })
    let v = (await getViewer())!
    expect([v.isStaff, v.isSchoolAdmin, staffGate(v)]).toEqual([false, false, 'teacherPending'])
    signIn({ role: 'school_admin', teacher_status: 'verified' })
    v = (await getViewer())!
    expect([v.isStaff, v.isSchoolAdmin, staffGate(v)]).toEqual([true, true, null])
    for (const teacher_status of ['rejected', 'revoked']) {
      signIn({ role: 'school_admin', teacher_status })
      v = (await getViewer())!
      expect([v.isStaff, v.isSchoolAdmin]).toEqual([false, false])
      expect(() => staffGate(v)).toThrow(/^REDIRECT \/teacher$/) // the page that says why (docs/01 §4.3)
    }
  })

  it('closes a revoked committee seat', async () => {
    signIn(
      { role: 'committee' },
      { committee_members: { data: { institution_name: 'Demo University', revoked_at: null } } },
    )
    expect(await getViewer()).toMatchObject({
      isCommittee: true,
      institution: 'Demo University',
      committeeSeatRevoked: false,
    })
    signIn(
      { role: 'committee' },
      { committee_members: { data: { institution_name: 'Demo University', revoked_at: 'x' } } },
    )
    expect(await getViewer()).toMatchObject({ isCommittee: false, committeeSeatRevoked: true })
  })

  it('sends people without a finished profile to onboarding', async () => {
    signIn({ onboarded_at: null })
    await expect(requireOnboarded({ roleHint: 'teacher' })).rejects.toThrow('REDIRECT /onboarding?role=teacher')
    claims = { sub: 'u-2' }
    tables = { coordinator_grants: { data: [] } } // no profile row
    expect(await getViewer()).toMatchObject({ id: 'u-2', onboarded: false, isStudentMember: false })
    await expect(requireOnboarded()).rejects.toThrow(/^REDIRECT \/onboarding$/)
  })

  it('throws on a database error instead of showing onboarding again', async () => {
    signIn()
    tables.profiles = { data: null, error: { code: '57014', message: 'timeout' } }
    await expect(getViewer()).rejects.toThrow('viewer: 57014')
  })

  it('requireRole redirects to the caller’s own home', async () => {
    signIn({ role: 'teacher', teacher_status: 'verified' })
    await expect(requireRole('student')).rejects.toThrow('REDIRECT /teacher')
    expect((await requireRole('teacher')).role).toBe('teacher')
  })
})
