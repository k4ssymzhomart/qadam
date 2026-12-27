import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// P2 §8 «No enumeration»: what Auth answers for a registered, a new and an unconfirmed address differs, also when the
// same address asks twice within a minute. Our answers must not.
type AuthError = { code?: string; message?: string; status?: number }
const PAUSE: AuthError = {
  code: 'over_email_send_rate_limit',
  message: 'For security purposes, you can only request this after 42 seconds.',
  status: 429,
}
const HOURLY: AuthError = { code: 'over_email_send_rate_limit', message: 'email rate limit exceeded', status: 429 }
const OUTAGE: AuthError = { code: 'unexpected_failure', message: 'Error sending confirmation email', status: 500 }

let error: AuthError | null = null
const answer = vi.fn<(input: unknown) => Promise<{ data: object; error: AuthError | null }>>()
const domainAllowed =
  vi.fn<(name: string, args: unknown) => Promise<{ data: boolean | null; error: AuthError | null }>>()
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, has: () => true, set: () => {} }),
}))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/lib/supabase/server', () => ({
  createLetterClient: () => ({
    auth: { signInWithOtp: answer, signUp: answer, resend: answer, resetPasswordForEmail: answer },
    rpc: domainAllowed,
  }),
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: 'me' } } }), updateUser: answer },
  }),
}))

const a = await import('@/features/auth/actions')
const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)

const email = 'aru@mail.ru'
const asks = {
  sendEmailCode: () => a.sendEmailCode({ email, role: 'student' }),
  signUpWithPassword: () => a.signUpWithPassword({ email, password: 'correct horse', role: 'student' }),
  resendConfirmation: () => a.resendConfirmation({ email }),
  requestPasswordReset: () => a.requestPasswordReset({ email }),
}
const after = async (failure: AuthError | null, ask: () => Promise<unknown>) => {
  error = failure
  return ask()
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') })
  error = null
  answer.mockReset().mockImplementation(async () => ({ data: {}, error }))
  domainAllowed.mockReset().mockResolvedValue({ data: true, error: null })
  log.mockClear()
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://qadam.test')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('an address that asks again within a minute', () => {
  it.each(Object.entries(asks))('%s answers as if a letter had just gone out', async (_, ask) => {
    const sent = await after(null, ask)
    const paused = await after(PAUSE, ask)
    expect(sent).toMatchObject({ ok: true })
    expect(paused).toEqual(sent)
    expect(JSON.stringify(paused)).not.toContain('42') // the remaining seconds would tell the same
    expect(JSON.stringify(log.mock.calls)).toContain('over_email_send_rate_limit')
    expect(JSON.stringify(log.mock.calls)).not.toContain(email)
  })
})

describe('no letters for anybody this hour', () => {
  it('says so where every address would get a letter', async () => {
    expect(await after(HOURLY, asks.sendEmailCode)).toEqual({
      ok: false,
      error: { key: 'auth.errors.over_email_send_rate_limit' },
    })
  })
  it.each(['signUpWithPassword', 'resendConfirmation', 'requestPasswordReset'] as const)(
    '%s stays silent: a registered address meets no limit there',
    async (name) => {
      expect(await after(HOURLY, asks[name])).toEqual(await after(null, asks[name]))
    },
  )
})

it('a broken mail server is not passed off as a letter on its way', async () => {
  for (const name of ['sendEmailCode', 'signUpWithPassword', 'resendConfirmation'] as const)
    expect(await after(OUTAGE, asks[name]), name).toEqual({ ok: false, error: { key: 'auth.errors.generic' } })
})

describe('a throwaway mailbox (P6 §0 item 12)', () => {
  const names = ['sendEmailCode', 'signUpWithPassword'] as const
  const refused = { ok: false, error: { key: 'errors.email_domain_blocked', field: 'email' } }

  it.each(names)(
    '%s refuses it before Auth hears of it, so nobody learns whether there is an account',
    async (name) => {
      domainAllowed.mockResolvedValue({ data: false, error: null })
      expect(await after(null, asks[name])).toEqual(refused)
      expect(await after(PAUSE, asks[name])).toEqual(refused)
      expect(domainAllowed).toHaveBeenCalledWith('email_domain_allowed', { p_email: email })
      expect(answer).not.toHaveBeenCalled()
    },
  )

  it.each(names)('%s sends the letter when the list cannot be read: the coupon asks again', async (name) => {
    const asUsual = await after(null, asks[name])
    domainAllowed.mockResolvedValue({ data: null, error: { code: '57014', message: `timeout for ${email}` } })
    expect(await after(null, asks[name])).toEqual(asUsual)
    expect(answer).toHaveBeenCalledTimes(2)
    expect(log).toHaveBeenCalledWith({ scope: 'auth.email_domain', code: '57014' })
    expect(JSON.stringify(log.mock.calls)).not.toContain(email)
  })

  it('the letters to an account that is there already do not ask', async () => {
    domainAllowed.mockResolvedValue({ data: false, error: null })
    expect(await asks.resendConfirmation()).toMatchObject({ ok: true })
    expect(await asks.requestPasswordReset()).toMatchObject({ ok: true })
    expect(domainAllowed).not.toHaveBeenCalled()
  })

  it('a wrong address or password is named without a question to the database', async () => {
    expect(await a.sendEmailCode({ email: 'aru@' })).toMatchObject({ error: { field: 'email' } })
    expect(await a.signUpWithPassword({ email, password: 'short7!' })).toMatchObject({ error: { field: 'password' } })
    expect(domainAllowed).not.toHaveBeenCalled()
  })
})

describe('a new password bcrypt could not read whole', () => {
  const refused = (key: string) => ({ ok: false, error: { key: `auth.errors.${key}`, field: 'password' } })
  const forms = {
    signUpWithPassword: (password: string) => a.signUpWithPassword({ email, password }),
    updatePassword: (password: string) => a.updatePassword({ password }),
  }
  it.each(Object.entries(forms))('%s tells too long from too short', async (_, save) => {
    expect(await save('\u049b'.repeat(37))).toEqual(refused('password_too_long'))
    expect(await save('a'.repeat(73))).toEqual(refused('password_too_long'))
    expect(await save('short7!')).toEqual(refused('weak_password'))
    expect(answer).not.toHaveBeenCalled()
    expect(await save('\u049b'.repeat(36))).toMatchObject({ ok: true })
    expect(await save('a'.repeat(72))).toMatchObject({ ok: true })
  })
  it('a wrong address is named before the password', async () => {
    expect(await a.signUpWithPassword({ email: 'aru@', password: 'a'.repeat(73) })).toEqual({
      ok: false,
      error: { key: 'auth.errors.email_address_invalid', field: 'email' },
    })
  })
})
