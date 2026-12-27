import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { rememberNext, takeNext } from '@/features/auth/device'

// Every way a `next` can bring a person back after sign-in, with the addresses a browser turns into another host.
const signedIn = async () => ({ data: {}, error: null })
const oauth = vi.fn<(input: { options: { redirectTo: string } }) => Promise<{ data: { url: string }; error: null }>>()
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ origin: 'https://qadam.test' }),
  cookies: async () => ({ has: () => true, delete: () => {} }),
}))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: signedIn,
      verifyOtp: signedIn,
      exchangeCodeForSession: signedIn,
      signInWithOAuth: oauth,
    },
  }),
}))

const a = await import('@/features/auth/actions')
const callback = await import('@/app/auth/callback/route')
const confirm = await import('@/app/auth/confirm/route')

const HOSTILE = [
  '/..//evil.test/login',
  '/.//evil.test',
  '/me/..//evil.test',
  '/%2e%2e//evil.test',
  '/x/../auth/confirm',
]
const where = async (going: Promise<unknown>) => {
  const to = await going.then(
    () => 'nowhere',
    (e: Error) => e.message.replace('REDIRECT ', ''),
  )
  return to
}

beforeEach(() => {
  sessionStorage.clear()
  oauth.mockReset().mockResolvedValue({ data: { url: 'https://google.test/o' }, error: null })
})

describe.each(HOSTILE)('next=%s', (next) => {
  it('password and code end at home', async () => {
    const email = 'a@b.kz'
    expect(await where(a.signInWithPassword({ email, password: 'x', next }))).toBe('/')
    expect(await where(a.verifyEmailCode({ email, token: '123456', next }))).toBe('/')
  })
  it('Google and the letter do too', async () => {
    const form = new FormData()
    form.set('next', next)
    await where(a.startGoogle(form))
    const back = new URL(oauth.mock.calls[0]![0].options.redirectTo)
    expect([back.origin, back.searchParams.get('next')]).toEqual(['https://qadam.test', '/'])

    const query = `next=${encodeURIComponent(next)}`
    const answer = await callback.GET(new NextRequest(`https://qadam.test/auth/callback?code=c&${query}`))
    expect(answer.headers.get('location')).toBe('https://qadam.test/')
    const link = `https://qadam.test/auth/confirm?token_hash=h&type=email&next=`
    expect(await where(confirm.GET(new NextRequest(link + encodeURIComponent(next))))).toBe('/')
    expect(await where(confirm.GET(new NextRequest(link + encodeURIComponent(`https://qadam.test${next}`))))).toBe('/')
  })
  it('the page kept through onboarding is dropped', () => {
    rememberNext(next)
    expect(takeNext()).toBe('/home')
  })
})

it('a launch page stays recognisable after dot segments are resolved', async () => {
  const visit = (next: string) =>
    callback.GET(
      new NextRequest(`https://qadam.test/auth/callback?error=access_denied&next=${encodeURIComponent(next)}`),
    )
  expect((await visit('/go/binom')).headers.get('location')).toBe('https://qadam.test/go/binom?auth_error=google')
  expect((await visit('/go/../me')).headers.get('location')).toBe('https://qadam.test/login?error=access_denied')
})
