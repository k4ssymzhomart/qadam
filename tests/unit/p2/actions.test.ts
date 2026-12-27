import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Server Actions of sign-in and onboarding (P2 §5.5): what reaches Auth and the database, and what comes back.
type Answer = { data?: unknown; error: { code?: string; message?: string; status?: number } | null }
const ok: Answer = { data: {}, error: null }
const auth = {
  getClaims: vi.fn(async () => ({ data: claims ? { claims } : null, error: null })),
  signInWithOAuth: vi.fn<(options: unknown) => Promise<Answer>>(async () => ({
    data: { url: 'https://google.test/o' },
    error: null,
  })),
  signInWithOtp: vi.fn(async (): Promise<Answer> => ok),
  verifyOtp: vi.fn(async (): Promise<Answer> => ok),
  signInWithPassword: vi.fn(async (): Promise<Answer> => ok),
  signUp: vi.fn(async (): Promise<Answer> => ok),
  resend: vi.fn(async (): Promise<Answer> => ok),
  resetPasswordForEmail: vi.fn(async (): Promise<Answer> => ok),
  updateUser: vi.fn(async (): Promise<Answer> => ok),
  getUser: vi.fn(async (): Promise<{ error: { name: string } | null }> => ({ error: null })),
  signOut: vi.fn(async (): Promise<Answer> => ok),
}
let claims: Record<string, unknown> | null = null
const rpc = vi.fn<(name: string, args?: unknown) => Promise<Answer>>()
const updates: { table: string; values: unknown; id: unknown }[] = []
let updateError: Answer['error'] = null
const requestHeaders = new Map<string, string>()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const forget = vi.fn()

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (n: string) => requestHeaders.get(n) ?? null }),
  cookies: async () => ({ get: () => undefined, has: () => true, set: () => {}, delete: forget }),
}))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh: () => {} }))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'kk' }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/supabase/server', () => ({
  createLetterClient: () => ({ auth, rpc: async () => ({ data: true, error: null }) }),
  createClient: async () => ({
    auth,
    rpc,
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { first_name: 'Аружан', last_name: 'Сейткали', pseudonym: 'qadam-ab12c' },
            error: null,
          }),
        }),
      }),
      update: (values: unknown) => ({
        eq: async (_: string, id: unknown) => {
          updates.push({ table, values, id })
          return { error: updateError }
        },
      }),
    }),
  }),
}))

const a = await import('@/features/auth/actions')
const o = await import('@/features/onboarding/actions')
const p = await import('@/features/privacy/actions')

const form = (v: Record<string, string>) => {
  const f = new FormData()
  for (const [k, x] of Object.entries(v)) f.set(k, x)
  return f
}
const PASSWORD = 'correct horse'
const school = '11111111-1111-4111-8111-111111111111'
const student = {
  role: 'student',
  firstName: ' Аружан ',
  lastName: 'Сейткали',
  consent: true,
  schoolId: school,
  grade: 9,
}

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of [
    auth.signInWithOtp,
    auth.verifyOtp,
    auth.signInWithPassword,
    auth.signUp,
    auth.resend,
    auth.signOut,
    auth.updateUser,
    auth.resetPasswordForEmail,
  ])
    f.mockResolvedValue(ok)
  rpc.mockResolvedValue(ok)
  claims = { sub: 'me', app_metadata: { provider: 'google' } }
  updates.length = 0
  updateError = null
  requestHeaders.clear()
  requestHeaders.set('host', 'preview-2.test')
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://qadam.test')
})

describe('startGoogle', () => {
  const target = () =>
    new URL((auth.signInWithOAuth.mock.calls[0]![0] as { options: { redirectTo: string } }).options.redirectTo)

  it('comes back to the host the visitor is on, not to the site URL (C13)', async () => {
    requestHeaders.set('origin', 'https://preview-1.test')
    await expect(a.startGoogle(form({ role: 'teacher' }))).rejects.toThrow('REDIRECT https://google.test/o')
    expect(target().origin).toBe('https://preview-1.test')
    expect(target().searchParams.get('next')).toBe('/onboarding?role=teacher')
  })
  it('has Google show its accounts: the next person on this phone is somebody else (docs/04 FM-24)', async () => {
    await expect(a.startGoogle(form({}))).rejects.toThrow('REDIRECT https://google.test/o')
    expect(auth.signInWithOAuth.mock.calls[0]![0]).toMatchObject({
      options: { queryParams: { prompt: 'select_account' } },
    })
  })
  it('never forwards to a foreign address', async () => {
    await expect(a.startGoogle(form({ next: '//evil.test' }))).rejects.toThrow('REDIRECT')
    expect(target().origin).toBe('https://preview-2.test')
    expect(target().searchParams.get('next')).toBe('/')
  })
  it('takes along nothing that somebody else has typed on /go before (N6)', async () => {
    forget.mockClear()
    auth.signInWithOAuth.mockImplementationOnce(async () => {
      expect(forget).toHaveBeenCalledExactlyOnceWith('qadam_launch')
      return { data: { url: 'https://google.test/o' }, error: null }
    })
    await expect(a.startGoogle(form({ next: '/go/binom' }))).rejects.toThrow('REDIRECT https://google.test/o')
  })
  it('reports a failed start on /login', async () => {
    auth.signInWithOAuth.mockResolvedValueOnce({ data: { url: null }, error: { code: 'x' } })
    await expect(a.startGoogle(form({}))).rejects.toThrow('REDIRECT /login?error=oauth_start')
  })
})

describe('email code', () => {
  it('normalises the address and links back to the site', async () => {
    const res = await a.sendEmailCode({ email: ' Aru@Mail.RU ', role: 'student' })
    expect(res).toMatchObject({ ok: true, data: { sentAt: expect.any(Number) } })
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'aru@mail.ru',
      options: {
        shouldCreateUser: true,
        emailRedirectTo: 'https://qadam.test/onboarding?role=student',
        data: { locale: 'kk' },
      },
    })
  })
  it('refuses a malformed address before Auth sees it', async () => {
    expect(await a.sendEmailCode({ email: 'aru@' })).toEqual({
      ok: false,
      error: { key: 'auth.errors.email_address_invalid', field: 'email' },
    })
    expect(auth.signInWithOtp).not.toHaveBeenCalled()
  })
  it('opens the wanted page after the right code and reports a wrong one', async () => {
    await expect(a.verifyEmailCode({ email: 'a@b.kz', token: '123 456', next: '/teacher/school' })).rejects.toThrow(
      'REDIRECT /teacher/school',
    )
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'a@b.kz', token: '123456', type: 'email' })
    auth.verifyOtp.mockResolvedValueOnce({ error: { code: 'otp_expired' } })
    expect(await a.verifyEmailCode({ email: 'a@b.kz', token: '123456' })).toEqual({
      ok: false,
      error: { key: 'auth.errors.otp_expired' },
    })
  })
})

describe('password', () => {
  it('signs in, and never says which part was wrong', async () => {
    await expect(a.signInWithPassword({ email: 'a@b.kz', password: PASSWORD, role: 'committee' })).rejects.toThrow(
      'REDIRECT /onboarding?role=committee',
    )
    auth.signInWithPassword.mockResolvedValueOnce({ error: { code: 'invalid_credentials' } })
    expect(await a.signInWithPassword({ email: 'a@b.kz', password: PASSWORD })).toEqual({
      ok: false,
      error: { key: 'auth.errors.invalid_credentials' },
    })
  })
  it('answers a new and a taken address alike', async () => {
    const fresh = await a.signUpWithPassword({ email: 'aru@mail.ru', password: PASSWORD, role: 'student' })
    auth.signUp.mockResolvedValueOnce({ data: { user: null }, error: { code: 'user_already_exists' } })
    const taken = await a.signUpWithPassword({ email: 'aru@mail.ru', password: PASSWORD, role: 'student' })
    expect(fresh).toEqual({ ok: true, data: { maskedEmail: 'a•••@mail.ru' } })
    expect(taken).toEqual(fresh)
  })
  it('refuses a short password without echoing it', async () => {
    const res = await a.signUpWithPassword({ email: 'aru@mail.ru', password: 'short7!' })
    expect(res).toEqual({ ok: false, error: { key: 'auth.errors.weak_password', field: 'password' } })
    expect(JSON.stringify(res)).not.toContain('short7!')
    expect(auth.signUp).not.toHaveBeenCalled()
  })
  it('writes neither the password nor the address to the log [N7]', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = { code: 'unexpected_failure', message: `a@b.kz ${PASSWORD}` }
    auth.signInWithPassword.mockResolvedValueOnce({ error })
    auth.signUp.mockResolvedValueOnce({ data: { user: null }, error })
    await a.signInWithPassword({ email: 'a@b.kz', password: PASSWORD })
    await a.signUpWithPassword({ email: 'a@b.kz', password: PASSWORD, role: 'student' })
    expect(log).toHaveBeenCalled()
    expect(JSON.stringify(log.mock.calls)).not.toMatch(new RegExp(`${PASSWORD}|a@b.kz`))
    log.mockRestore()
  })
  it('gives the same answer to every reset request', async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: { code: 'over_email_send_rate_limit' } })
    expect(await a.requestPasswordReset({ email: 'a@b.kz' })).toEqual({ ok: true, data: undefined })
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.kz', {
      redirectTo: 'https://qadam.test/me/settings?section=password',
    })
  })
})

describe('sign-out', () => {
  it('ends this session only, or all of them with a local fallback', async () => {
    await a.signOut()
    expect(auth.signOut).toHaveBeenLastCalledWith({ scope: 'local' })
    auth.signOut.mockResolvedValueOnce({ error: { code: 'x' } })
    expect(await a.signOutEverywhere()).toEqual({ ok: true, data: { everywhere: false } })
    expect(auth.signOut.mock.calls.slice(-2)).toEqual([[{ scope: 'global' }], [{ scope: 'local' }]])
  })
  it('does not report «everywhere» for a session that has already ended', async () => {
    auth.signOut.mockClear()
    auth.getUser.mockResolvedValueOnce({ error: { name: 'AuthSessionMissingError' } })
    await expect(a.signOutEverywhere()).rejects.toThrow(/\/login/)
    expect(auth.signOut).not.toHaveBeenCalled()
  })
  it('still signs this device out when Auth cannot be asked', async () => {
    auth.getUser.mockResolvedValueOnce({ error: { name: 'AuthRetryableFetchError' } })
    auth.signOut.mockResolvedValueOnce({ error: { code: 'x' } })
    expect(await a.signOutEverywhere()).toEqual({ ok: true, data: { everywhere: false } })
  })
})

describe('completeOnboarding', () => {
  it('sends a student’s answers once and reports the membership', async () => {
    rpc.mockResolvedValueOnce({
      data: { school_verified_at: 'now', school_verified_via: 'join_code', school_id: school, grade: 9 },
      error: null,
    })
    const res = await o.completeOnboarding({ ...student, joinCode: 'binom1', method: 'password', source: 'showcase' })
    expect(res).toEqual({ ok: true, data: { verified: true } })
    expect(rpc).toHaveBeenCalledWith(
      'complete_onboarding',
      expect.objectContaining({
        p_role: 'student',
        p_first_name: 'Аружан',
        p_grade: 9,
        p_school_id: school,
        p_join_code: 'BINOM1',
        p_accept_terms: true,
        p_locale: 'kk',
        p_privacy_version: expect.any(String),
      }),
    )
    expect(track.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['signup_completed', { method: 'password', source: 'showcase' }],
      ['school_verified', { method: 'join_code' }],
    ])
  })
  it('falls back to what the session says when the browser lost the method', async () => {
    await o.completeOnboarding({ ...student, method: 'telepathy' })
    expect(track.mock.calls[0]![1]).toEqual({ method: 'google', source: 'organic' })
  })
  it('makes a teacher pending and tells the school', async () => {
    await expect(
      o.completeOnboarding({
        role: 'teacher',
        firstName: 'Гульнара',
        lastName: 'С',
        patronymic: 'Сериковна',
        displayName: 'Гульнара Сериковна',
        consent: true,
        schoolId: school,
        subjects: ['math'],
        deputy: true,
      }),
    ).rejects.toThrow('REDIRECT /teacher')
    expect(rpc).toHaveBeenCalledWith(
      'complete_onboarding',
      expect.objectContaining({
        p_role: 'teacher',
        p_request_school_admin: true,
        p_subjects: ['math'],
        p_patronymic: 'Сериковна',
      }),
    )
    expect(flushTelegram).toHaveBeenCalled()
  })
  it('stores a committee position and opens the committee page', async () => {
    await expect(
      o.completeOnboarding({
        role: 'committee',
        firstName: 'Д',
        lastName: 'А',
        consent: true,
        inviteCode: 'kom demo 0001',
        position: 'Декан',
      }),
    ).rejects.toThrow('REDIRECT /committee')
    expect(rpc).toHaveBeenCalledWith(
      'complete_onboarding',
      expect.objectContaining({ p_invite_code: 'KOM-DEMO-0001', p_staff_title: 'Декан' }),
    )
  })
  it('refuses a role nobody may choose, and missing consent', async () => {
    for (const bad of [{ ...student, role: 'admin' }, { ...student, consent: false }, null])
      expect(await o.completeOnboarding(bad)).toEqual({ ok: false, error: { key: 'errors.invalid_input' } })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('passes on a known database refusal', async () => {
    rpc.mockResolvedValueOnce({ error: { code: 'P0001', message: 'invite_invalid' } })
    expect(await o.completeOnboarding(student)).toEqual({ ok: false, error: { key: 'errors.invite_invalid' } })
  })
  it('sends a signed-out caller to /login', async () => {
    claims = null
    await expect(o.completeOnboarding(student)).rejects.toThrow('REDIRECT /login')
  })
})

describe('invite, interests, signature, visibility', () => {
  it('names the institution or refuses the code', async () => {
    rpc.mockResolvedValueOnce({ data: 'Demo University', error: null })
    expect(await o.checkInvite({ code: 'KOM-DEMO-0001' })).toEqual({
      ok: true,
      data: { institution: 'Demo University' },
    })
    rpc.mockResolvedValueOnce({ data: null, error: null })
    expect(await o.checkInvite({ code: 'KOM-DEMO-0002' })).toEqual({
      ok: false,
      error: { key: 'errors.invite_invalid' },
    })
  })
  it('writes only to the caller’s own rows', async () => {
    await o.saveInterests({ interests: ['ecology', 'ecology'] })
    await p.saveSignature({ display: 'pseudonym', pseudonym: ' Мандарин ' })
    expect(updates).toEqual([
      { table: 'profiles', values: { interests: ['ecology'] }, id: 'me' },
      { table: 'profile_private', values: { author_display_default: 'pseudonym', pseudonym: 'Мандарин' }, id: 'me' },
    ])
  })
  it('saves a typed pseudonym with any signature', async () => {
    await p.saveSignature({ display: 'anonymous', pseudonym: 'Мандарин' })
    expect(updates.map((u) => u.values)).toEqual([{ author_display_default: 'anonymous' }, { pseudonym: 'Мандарин' }])
  })
  it('accepts the generated pseudonym, although a new one may not hold the brand', async () => {
    expect(await p.saveSignature({ display: 'pseudonym', pseudonym: 'qadam-ab12c' })).toEqual({
      ok: true,
      data: undefined,
    })
    expect(await p.saveSignature({ display: 'pseudonym', pseudonym: 'qadam-boss' })).toMatchObject({ ok: false })
  })
  it('refuses the real name and a taken pseudonym', async () => {
    expect(await p.saveSignature({ display: 'pseudonym', pseudonym: 'Аружан 2010' })).toEqual({
      ok: false,
      error: { key: 'errors.pseudonym_real_name', field: 'pseudonym' },
    })
    updateError = { code: '23505' }
    expect(await p.saveSignature({ display: 'pseudonym', pseudonym: 'Мандарин' })).toEqual({
      ok: false,
      error: { key: 'errors.pseudonym_taken', field: 'pseudonym' },
    })
  })
  it('asks the school when consent is missing', async () => {
    rpc.mockResolvedValueOnce({ error: { code: 'P0001', message: 'guardian_consent_required' } })
    expect(await p.setCommitteeVisibility({ visible: true })).toEqual({
      ok: false,
      error: { key: 'errors.guardian_consent_required' },
    })
    await p.requestGuardianConsent()
    expect(rpc).toHaveBeenLastCalledWith('request_guardian_consent')
  })
})
