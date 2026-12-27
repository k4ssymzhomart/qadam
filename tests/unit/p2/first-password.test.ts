import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// US-AUTH-03: whose password works after the address has been confirmed. Auth keeps the first password of an address
// that is not confirmed yet, whoever typed it. One address, two browsers: `here` and `elsewhere`.
type Changes = { password?: string; data?: Record<string, unknown> }
const EMAIL = 'aru@mail.ru'
const MINE = 'my own password'
const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

type Jar = Map<string, { value: string; options: object }>
let here: Jar
let jar: Jar // of the browser that sends the request
let account: { created_at: string; user_metadata: Record<string, unknown> } | null
let confirmedAgo: number
const updateUser = vi.fn<(changes: Changes) => Promise<{ error: { code: string; message?: string } | null }>>()
const verifyOtp = vi.fn(async (): Promise<object> => ({ data: { user: person() }, error: null }))
/** With the session cookies: anything it is asked before a sign-in shows in Set-Cookie */
const withCookies = { verifyOtp, updateUser, getUser: async () => ({ data: { user: person() } }) }

const person = () => {
  const now = Date.now()
  const at = (ago: number) => new Date(now - ago).toISOString()
  return { id: ID, email: EMAIL, email_confirmed_at: at(confirmedAgo), last_sign_in_at: at(-3), ...account! }
}

const letters = {
  signUp: async ({ options }: { options: { data: Record<string, unknown> } }) => {
    if (account)
      return Date.now() - Date.parse(account.created_at) > 60_000 // not confirmed yet: a letter a minute
        ? { data: { user: person() }, error: null }
        : { data: { user: null }, error: { code: 'over_email_send_rate_limit' } }
    account = { created_at: new Date().toISOString(), user_metadata: options.data }
    return { data: { user: person() }, error: null }
  },
  signInWithOtp: async () => {
    account ??= { created_at: new Date().toISOString(), user_metadata: {} }
    return { data: {}, error: null }
  },
  resetPasswordForEmail: async () => ({ data: {}, error: null }),
}

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-proto': 'https' }),
  cookies: async () => ({
    get: (name: string) => jar.get(name),
    has: (name: string) => jar.has(name),
    set: (name: string, value: string, options: object) => void jar.set(name, { value, options }),
    delete: (name: string) => void jar.delete(name),
  }),
}))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/features/auth/locale', () => ({ syncLocaleCookie: async () => {} }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: withCookies }),
  createLetterClient: () => ({ auth: letters, rpc: async () => ({ data: true, error: null }) }),
}))
const actions = await import('@/features/auth/actions')
const { GET, HEAD } = await import('@/app/auth/confirm/route')
const { hasToSetPassword } = await import('@/features/auth/first-password')

beforeEach(() => {
  here = jar = new Map()
  account = null
  confirmedAgo = 0
  vi.clearAllMocks()
  updateUser.mockImplementation(async ({ data }) => {
    Object.assign(account!.user_metadata, data)
    return { error: null }
  })
})
const inAnotherBrowser = async (visit: () => Promise<unknown>) => {
  jar = new Map()
  await visit()
  jar = here
}
const signUp = (email = EMAIL) => actions.signUpWithPassword({ email, password: MINE, role: 'student' })
const link = (type = 'email') =>
  expect(
    GET(new NextRequest(`http://localhost:3000/auth/confirm?token_hash=h&type=${type}&next=/onboarding`)),
  ).rejects.toThrow('REDIRECT /onboarding')
const code = (password?: string) =>
  expect(actions.verifyEmailCode({ email: EMAIL, token: '123456', password })).rejects.toThrow('REDIRECT /onboarding')
const passwords = () => updateUser.mock.calls.flatMap(([changes]) => changes.password ?? [])
const note = async () => hasToSetPassword({ auth: withCookies } as never)

describe('a link', () => {
  it('keeps the password in the browser that chose it', async () => {
    await signUp()
    await link()
    expect(updateUser).not.toHaveBeenCalled()
    expect(await note()).toBe(false)
    expect(jar.size).toBe(0) // the cookie has done its work
  })
  it('replaces it in any other browser by one that nobody knows, and onboarding says so', async () => {
    await inAnotherBrowser(signUp)
    await link()
    expect(passwords()).toHaveLength(1)
    expect(passwords()[0]!.length).toBeGreaterThan(30)
    expect(await note()).toBe(true)
    await link()
    expect(passwords()[1]).not.toBe(passwords()[0])
  })
  it('replaces the password of a stranger who was first, whatever this browser typed later', async () => {
    await inAnotherBrowser(signUp)
    account!.user_metadata = {} // straight through the API of Auth
    account!.created_at = new Date(Date.now() - 61_000).toISOString()
    await signUp()
    await link()
    expect(passwords()).toHaveLength(1)
    expect(await note()).toBe(true) // the password typed here does not work either
  })
  it('replaces it without a note for somebody who never chose one', async () => {
    await actions.sendEmailCode({ email: EMAIL })
    await link()
    expect(passwords()).toHaveLength(1)
    expect(await note()).toBe(false)
  })
  it('leaves the password alone when the address was confirmed before', async () => {
    await inAnotherBrowser(signUp)
    confirmedAgo = 60_000
    await link()
    await link('recovery')
    confirmedAgo = 0
    await link('email_change')
    expect(updateUser).not.toHaveBeenCalled()
  })
  it('is not used up by a scanner that only looks', () => {
    expect(HEAD().status).toBe(200)
    expect(verifyOtp).not.toHaveBeenCalled()
  })
  it('tries twice to replace the password, and the log has no address', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    updateUser.mockResolvedValue({ error: { code: 'unexpected_failure', message: EMAIL } })
    await inAnotherBrowser(signUp)
    await link()
    expect(updateUser).toHaveBeenCalledTimes(2)
    expect(log.mock.calls.at(-1)).toEqual([{ scope: 'auth.first_password', code: 'unexpected_failure' }])
    log.mockRestore()
  })
})

describe('a code', () => {
  it('sets the password that the sign-up page still has', async () => {
    await signUp()
    await code(MINE)
    expect(passwords()).toEqual([MINE])
    expect(await note()).toBe(false)
    account!.user_metadata = { password_set: false } // a mail scanner had opened the link of the first letter
    confirmedAgo = 60_000
    await code(MINE)
    expect(await note()).toBe(false)
  })
  it('changes nothing when it is wrong', async () => {
    await signUp()
    verifyOtp.mockResolvedValueOnce({ data: { user: null }, error: { code: 'otp_expired' } })
    expect(await actions.verifyEmailCode({ email: EMAIL, token: '123456', password: MINE })).toMatchObject({
      ok: false,
    })
    expect(updateUser).not.toHaveBeenCalled()
    await link() // the cookie is still there
    expect(updateUser).not.toHaveBeenCalled()
  })
  it.each([
    ['here', () => signUp()],
    ['in another browser', () => inAnotherBrowser(signUp)],
  ])('says so when the password was typed %s: Auth has forgotten it', async (_, before) => {
    await before()
    await actions.sendEmailCode({ email: EMAIL })
    await code()
    expect(passwords()).toEqual([])
    expect(await note()).toBe(true)
  })
  it('says so when the address had asked for a code before the password was typed', async () => {
    await actions.sendEmailCode({ email: EMAIL })
    await signUp()
    await code()
    expect(await note()).toBe(true)
  })
  it('changes nothing for somebody who never chose a password, or who signs in again', async () => {
    await actions.sendEmailCode({ email: EMAIL })
    await code()
    confirmedAgo = 60_000
    account!.user_metadata = { password_set: true }
    await code()
    expect(updateUser).not.toHaveBeenCalled()
  })
  it.each(['sendEmailCode', 'requestPasswordReset'] as const)(
    '%s takes the password of its own address only',
    async (ask) => {
      await signUp()
      await actions[ask]({ email: 'dana@mail.ru' })
      await link()
      expect(updateUser).not.toHaveBeenCalled()
      await signUp()
      account = null
      await signUp()
      await actions[ask]({ email: EMAIL })
      await link()
      expect(passwords()).toHaveLength(1)
    },
  )
})

it('the note goes with the next password, on every device', async () => {
  await inAnotherBrowser(signUp)
  await link()
  vi.spyOn(await import('@/lib/auth/viewer'), 'requireUserId').mockResolvedValue(ID)
  expect(await actions.updatePassword({ password: 'a new password' })).toEqual({ ok: true, data: undefined })
  expect(await note()).toBe(false)
})

it('the answer to a sign-up looks the same for a new and a known address', async () => {
  const answers = []
  for (const known of [false, true]) {
    account = known ? { created_at: '2026-12-01T00:00:00Z', user_metadata: {} } : null
    jar = new Map()
    const answer = await signUp()
    const [[name, { value, options }], ...more] = [...jar] as [[string, { value: string; options: object }]]
    expect(value).toMatch(/^[0-9a-f-]{36}\.[0-9a-f]{16}$/)
    expect(value.startsWith(ID)).toBe(!known)
    answers.push({ answer, name, options, more, address: value.split('.')[1] })
  }
  expect(answers[0]).toEqual(answers[1])
  expect(answers[0]!.options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax' })
})
