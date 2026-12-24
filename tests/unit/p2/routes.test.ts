import { describe, expect, it } from 'vitest'
import { onboardingHref, roleHome, safeNext } from '@/lib/auth/routes'

describe('safeNext (P2 §5.5): only same-origin paths survive', () => {
  it.each(['/home', '/onboarding?role=teacher', '/go/binom', '/authors'])('keeps %s', (path) => {
    expect(safeNext(path)).toBe(path)
  })

  it.each([
    '//evil.com',
    'https://evil.com',
    '/\\evil.com',
    '/auth',
    '/auth/callback',
    '/home\n',
    '/\t/evil.com',
    'home',
    '',
    `/${'a'.repeat(512)}`,
    null,
    undefined,
    42,
  ])('turns %j into /', (value) => {
    expect(safeNext(value)).toBe('/')
  })
})

// The browser drops dot segments, tabs and escapes before it follows a link, so the text alone proves nothing.
describe('safeNext: what the browser would make of the address', () => {
  const HOSTILE = [
    '/..//evil.com/login',
    '/.//evil.com',
    '/./..//evil.com',
    '/x/..//evil.com',
    '/me/../..//evil.com',
    '/%2e%2e//evil.com',
    '/%2E%2e//evil.com',
    '/.%2e//evil.com',
    '/%2e//evil.com',
    '/x/%2e%2e//evil.com',
    '/..///evil.com',
    '/%2e%2e%2f%2fevil.com',
    '/%2f/evil.com',
    '/%2F%2Fevil.com',
    '/%5cevil.com',
    '/%5C%5Cevil.com',
    '/..\\/evil.com',
    '/\t/evil.com',
    '/.\t.//evil.com',
    '/\r/evil.com',
    '/%09/evil.com//',
    '/%0d%0aSet-Cookie:x=1',
    '/home//evil.com',
    ' //evil.com',
    '///evil.com',
    '/%zz',
    '/home/%',
    'javascript:alert(1)',
    'data:text/html,x',
    'http:/evil.com',
  ]
  it.each(HOSTILE)('refuses %j', (value) => {
    expect(safeNext(value)).toBe('/')
  })

  it.each(['/x/../auth/callback', '/%61uth/confirm', '/x/%2e%2e/auth', '/./auth/', '/auth?x=1', '/auth#x'])(
    'finds the /auth route in %j',
    (value) => {
      expect(safeNext(value)).toBe('/')
    },
  )

  it.each([
    ['/x/../home', '/home'],
    ['/..', '/'],
    ['/home ', '/home'],
    ['/explore?q=\u049b\u0430\u0434\u0430\u043c', '/explore?q=%D2%9B%D0%B0%D0%B4%D0%B0%D0%BC'],
    ['/volunteer/1?tab=people&x=//y#top', '/volunteer/1?tab=people&x=//y#top'],
    ['/login?next=%2F..%2F%2Fevil.com', '/login?next=%2F..%2F%2Fevil.com'], // checked again when /login reads it
    ['/@evil.com', '/@evil.com'],
    ['/;evil.com', '/;evil.com'],
    ['/\uff0fevil.com', '/%EF%BC%8Fevil.com'], // a look-alike slash is an ordinary character
  ])('%j becomes %j', (value, path) => {
    expect(safeNext(value)).toBe(path)
  })

  it('measures the length after escaping too', () => {
    expect(safeNext(`/${'\u0430'.repeat(200)}`)).toBe('/')
    expect(safeNext(`/${'a'.repeat(511)}`)).toHaveLength(512)
  })

  it('whatever comes in, the answer stays on this site and does not change when read again', () => {
    const parts = [
      '/',
      '//',
      '.',
      '..',
      '%2e',
      '%2F',
      '%5c',
      '\\',
      '\t',
      '@',
      ':',
      '?',
      '#',
      'evil.com',
      'auth',
      'x',
      ' ',
    ]
    const site = 'https://qadam.test'
    let seed = 7
    const next = () => (seed = (seed * 48271) % 2147483647)
    for (let i = 0; i < 20_000; i++) {
      const value = '/' + Array.from({ length: 1 + (next() % 6) }, () => parts[next() % parts.length]).join('')
      const path = safeNext(value)
      const landed = new URL(path, `${site}/login`)
      expect(landed.origin, value).toBe(site)
      expect(new URL(`${site}${path}`).origin, value).toBe(site)
      expect(landed.pathname, value).not.toMatch(/^\/(auth(\/|$)|\/)/)
      expect(safeNext(path), value).toBe(path)
    }
  })
})

describe('roleHome (docs/03 §5.13)', () => {
  it.each([
    ['student', '/home'],
    ['teacher', '/teacher'],
    ['school_admin', '/teacher'],
    ['committee', '/committee'],
    ['admin', '/admin'],
  ] as const)('%s → %s', (role, home) => {
    expect(roleHome({ role, onboarded: true })).toBe(home)
    expect(roleHome({ role, onboarded: false })).toBe('/onboarding')
  })
})

describe('onboardingHref', () => {
  it('carries a self-service role and nothing else', () => {
    expect(onboardingHref('teacher')).toBe('/onboarding?role=teacher')
    expect(onboardingHref(null)).toBe('/onboarding')
    // school_admin and admin are never self-assigned
    expect(onboardingHref('admin')).toBe('/onboarding')
    expect(onboardingHref('x&next=//evil.com')).toBe('/onboarding')
  })
})
